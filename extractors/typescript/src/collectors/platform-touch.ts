import ts from 'typescript';
import type { ChannelKind, ChannelOperation } from '../snapshot/snapshot-model.ts';
import { unwrapExpression } from './declared-symbol.ts';

export interface PlatformTouch {
  kind: ChannelKind;
  op: ChannelOperation;
  api: string;
  area: string;
  keyNode?: ts.Node;
  fixedKey?: string;
  handlerNode?: ts.Node;
  isLibrary?: boolean;
}

const STORAGE_OPERATIONS: Readonly<Record<string, ChannelOperation>> = { getItem: 'read', key: 'read', setItem: 'write', removeItem: 'remove', clear: 'remove' };
const CACHE_OPERATIONS: Readonly<Record<string, ChannelOperation>> = { open: 'open', match: 'read', delete: 'remove' };
const CONNECTIVITY_EVENTS = new Set(['online', 'offline']);
const LIFECYCLE_EVENTS = new Set(['visibilitychange', 'beforeunload', 'pagehide', 'pageshow', 'freeze', 'resume', 'storage']);
const INTERFACE_EVENTS = new Set([
  'click', 'dblclick', 'contextmenu', 'keydown', 'keyup', 'keypress', 'input', 'change', 'submit', 'reset', 'focus', 'blur', 'focusin', 'focusout',
  'mousedown', 'mouseup', 'mousemove', 'mouseenter', 'mouseleave', 'mouseover', 'mouseout', 'pointerdown', 'pointerup', 'pointermove', 'pointerenter',
  'pointerleave', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel', 'scroll', 'resize', 'load', 'error', 'abort',
  'animationend', 'transitionend', 'dragstart', 'dragend', 'dragover', 'drop', 'copy', 'paste', 'cut', 'select', 'selectionchange', 'fullscreenchange',
  'beforeprint', 'afterprint', 'ended', 'play', 'pause', 'cancel', 'close', 'toggle', 'loadingdone', 'messageerror', 'unhandledrejection',
]);
const LIBRARY_LISTENER_NAME = /^(use)?(on[A-Z]\w*|on|addListener|listen\w*|subscribe\w*|use\w*Event\w*|\w*EventListener)$/;
const ENUMERATING_METHODS = new Set(['keys', 'entries', 'values']);

export function classifyEventName(name: string | undefined): ChannelKind | undefined {
  if (name === undefined) {
    return 'event';
  }

  if (CONNECTIVITY_EVENTS.has(name)) {
    return 'connectivity';
  }

  if (LIFECYCLE_EVENTS.has(name)) {
    return 'lifecycle';
  }

  return INTERFACE_EVENTS.has(name) ? undefined : 'event';
}

export function findCallTouch(call: ts.CallExpression, checker: ts.TypeChecker): PlatformTouch | undefined {
  const callee = unwrapExpression(call.expression);

  if (ts.isIdentifier(callee) && callee.text === 'setInterval' && isPlatformDeclared(callee, checker)) {
    return { kind: 'timer', op: 'schedule', api: 'setInterval', area: 'timer', fixedKey: 'interval', handlerNode: call.arguments[0] };
  }

  if (ts.isPropertyAccessExpression(callee)) {
    return findMethodTouch(call, callee, checker) ?? findEnumerationTouch(call, callee, checker) ?? findLibraryListener(call, callee.name.text, checker);
  }

  return ts.isIdentifier(callee) ? findLibraryListener(call, callee.text, checker) : undefined;
}

export function findPropertyTouch(access: ts.PropertyAccessExpression, checker: ts.TypeChecker): PlatformTouch | undefined {
  const name = access.name.text;
  const receiverType = readTypeName(access.expression, checker);

  if (name === 'onLine' && receiverType === 'Navigator') {
    return { kind: 'connectivity', op: 'check', api: 'navigator.onLine', area: 'navigator.onLine' };
  }

  const isAssigned = ts.isBinaryExpression(access.parent) && access.parent.left === access && access.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken;

  if ((name === 'ononline' || name === 'onoffline') && receiverType === 'Window' && isAssigned) {
    return { kind: 'connectivity', op: 'listen', api: `window.${name}`, area: 'event', fixedKey: name.slice(2), handlerNode: (access.parent as ts.BinaryExpression).right };
  }

  return undefined;
}

function findMethodTouch(call: ts.CallExpression, callee: ts.PropertyAccessExpression, checker: ts.TypeChecker): PlatformTouch | undefined {
  const method = callee.name.text;
  const receiverType = readTypeName(callee.expression, checker);
  const area = describeStorageArea(callee.expression, checker);

  if (receiverType === 'Storage' && STORAGE_OPERATIONS[method] !== undefined) {
    const op = STORAGE_OPERATIONS[method];

    return method === 'clear' ? { kind: 'storage', op, api: `${area}.clear`, area, fixedKey: '*' } : { kind: 'storage', op, api: `${area}.${method}`, area, keyNode: call.arguments[0] };
  }

  if (receiverType === 'IDBFactory' && method === 'open') {
    return { kind: 'storage', op: 'open', api: 'indexedDB.open', area: 'indexedDB', keyNode: call.arguments[0] };
  }

  if (receiverType === 'CacheStorage' && CACHE_OPERATIONS[method] !== undefined) {
    return { kind: 'storage', op: CACHE_OPERATIONS[method], api: `caches.${method}`, area: 'cacheStorage', keyNode: call.arguments[0] };
  }

  return findEventTouch(call, method, receiverType) ?? findBackgroundTouch(method, receiverType);
}

function findEventTouch(call: ts.CallExpression, method: string, receiverType: string | undefined): PlatformTouch | undefined {
  const isEventTarget = receiverType === 'Window' || receiverType === 'Document' || receiverType === 'EventTarget' || receiverType === 'ServiceWorkerContainer' || receiverType === 'BroadcastChannel';

  if (!isEventTarget) {
    return undefined;
  }

  if (method === 'addEventListener') {
    return { kind: 'event', op: 'listen', api: `${receiverType}.addEventListener`, area: 'event', keyNode: call.arguments[0], handlerNode: call.arguments[1] };
  }

  if (method === 'dispatchEvent') {
    const event = call.arguments[0] === undefined ? undefined : unwrapExpression(call.arguments[0]);
    const nameNode = event !== undefined && ts.isNewExpression(event) ? event.arguments?.[0] : undefined;

    return { kind: 'event', op: 'emit', api: `${receiverType}.dispatchEvent`, area: 'event', keyNode: nameNode };
  }

  return method === 'postMessage' && receiverType === 'BroadcastChannel' ? { kind: 'event', op: 'emit', api: 'BroadcastChannel.postMessage', area: 'broadcast', fixedKey: '*' } : undefined;
}

function findBackgroundTouch(method: string, receiverType: string | undefined): PlatformTouch | undefined {
  return method === 'register' && receiverType === 'ServiceWorkerContainer' ? { kind: 'background', op: 'register', api: 'serviceWorker.register', area: 'serviceWorker', fixedKey: '' } : undefined;
}

function findEnumerationTouch(call: ts.CallExpression, callee: ts.PropertyAccessExpression, checker: ts.TypeChecker): PlatformTouch | undefined {
  const storageArgument = ENUMERATING_METHODS.has(callee.name.text) ? call.arguments.find((argument) => readTypeName(argument, checker) === 'Storage') : undefined;

  if (storageArgument === undefined) {
    return undefined;
  }

  const area = describeStorageArea(storageArgument, checker);

  return { kind: 'storage', op: 'scan', api: `${callee.getText()}(${area})`, area, fixedKey: '*' };
}

function findLibraryListener(call: ts.CallExpression, calleeName: string, checker: ts.TypeChecker): PlatformTouch | undefined {
  const first = call.arguments[0] === undefined ? undefined : unwrapExpression(call.arguments[0]);
  const eventName = first !== undefined && ts.isStringLiteralLike(first) ? first.text : undefined;
  const kind = eventName === undefined ? undefined : classifyEventName(eventName);
  const isPlatformEvent = kind === 'connectivity' || kind === 'lifecycle';
  const isPlatformReceiver = ts.isPropertyAccessExpression(call.expression) && readTypeName(call.expression.expression, checker) !== undefined;

  if (!isPlatformEvent || isPlatformReceiver || !LIBRARY_LISTENER_NAME.test(calleeName)) {
    return undefined;
  }

  return { kind, op: 'listen', api: call.expression.getText(), area: 'event', fixedKey: eventName, handlerNode: call.arguments[1], isLibrary: true };
}

function describeStorageArea(expression: ts.Expression, checker: ts.TypeChecker): string {
  const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(expression) ? expression.name : expression);
  const name = symbol?.getName();

  return name === 'localStorage' || name === 'sessionStorage' ? name : 'webStorage';
}

function readTypeName(expression: ts.Expression, checker: ts.TypeChecker): string | undefined {
  const type = checker.getTypeAtLocation(expression);
  const symbol = type.getSymbol() ?? type.aliasSymbol;
  const declaration = symbol?.declarations?.[0];

  return declaration !== undefined && isPlatformFile(declaration.getSourceFile()) ? symbol?.getName() : undefined;
}

function isPlatformDeclared(identifier: ts.Identifier, checker: ts.TypeChecker): boolean {
  const declaration = checker.getSymbolAtLocation(identifier)?.declarations?.[0];

  return declaration !== undefined && isPlatformFile(declaration.getSourceFile());
}

function isPlatformFile(sourceFile: ts.SourceFile): boolean {
  return sourceFile.fileName.endsWith('/__digua__/platform-types.d.ts');
}
