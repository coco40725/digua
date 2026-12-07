import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { findConstantValue, normalizeUrlPath, renderUrlText, WILDCARD_SEGMENT } from './url-text.ts';

interface HttpTarget {
  method: string;
  urlText: string;
}

const AXIOS_NAME = 'axios';
const FETCH_NAME = 'fetch';
const GLOBAL_OBJECT_NAMES = new Set(['window', 'globalThis', 'self']);
const HTTP_VERBS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options']);
const ABSOLUTE_URL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

export function collectHttpRequest(fromId: string, call: ts.CallExpression, context: SourceContext): void {
  const target = findHttpTarget(call, context.checker);

  if (target === undefined) {
    return;
  }

  const evidence = context.createEvidence(call);
  const path = normalizeUrlPath(target.urlText);

  if (path === undefined) {
    context.buffer.addUnresolved({ from: fromId, reason: 'dynamic', detail: `${target.method} ${target.urlText}`, evidence });

    return;
  }

  context.buffer.addRequest({ from: fromId, protocol: 'http', method: target.method, path, evidence });
}

function findHttpTarget(call: ts.CallExpression, checker: ts.TypeChecker): HttpTarget | undefined {
  const callee = unwrapExpression(call.expression);

  if (isFetch(callee)) {
    return readFetchTarget(call, checker);
  }

  const clientBaseUrl = findAxiosBaseUrl(callee, checker);

  if (clientBaseUrl !== undefined) {
    return readAxiosConfigTarget(call.arguments, clientBaseUrl, checker);
  }

  if (!ts.isPropertyAccessExpression(callee)) {
    return undefined;
  }

  const receiverBaseUrl = findAxiosBaseUrl(callee.expression, checker);

  return receiverBaseUrl === undefined ? undefined : readAxiosMethodTarget(callee.name.text, call.arguments, receiverBaseUrl, checker);
}

function isFetch(callee: ts.Expression): boolean {
  if (ts.isIdentifier(callee)) {
    return callee.text === FETCH_NAME;
  }

  return ts.isPropertyAccessExpression(callee) && callee.name.text === FETCH_NAME && ts.isIdentifier(callee.expression) && GLOBAL_OBJECT_NAMES.has(callee.expression.text);
}

function readFetchTarget(call: ts.CallExpression, checker: ts.TypeChecker): HttpTarget | undefined {
  const [urlArgument, optionsArgument] = call.arguments;

  if (urlArgument === undefined) {
    return undefined;
  }

  const methodExpression = findObjectProperty(optionsArgument, 'method');

  return { method: renderMethod(methodExpression, checker), urlText: renderUrlText(urlArgument, checker) };
}

function readAxiosMethodTarget(verb: string, callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, checker: ts.TypeChecker): HttpTarget | undefined {
  if (verb === 'request') {
    return readAxiosConfigTarget(callArguments, baseUrl, checker);
  }

  const urlArgument = callArguments[0];

  if (!HTTP_VERBS.has(verb) || urlArgument === undefined) {
    return undefined;
  }

  return { method: verb.toUpperCase(), urlText: joinBaseUrl(baseUrl, renderUrlText(urlArgument, checker)) };
}

function readAxiosConfigTarget(callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, checker: ts.TypeChecker): HttpTarget | undefined {
  const [firstArgument, secondArgument] = callArguments;

  if (firstArgument === undefined) {
    return undefined;
  }

  const isConfigOnly = ts.isObjectLiteralExpression(unwrapExpression(firstArgument));
  const urlExpression = isConfigOnly ? findObjectProperty(firstArgument, 'url') : firstArgument;
  const methodExpression = findObjectProperty(isConfigOnly ? firstArgument : secondArgument, 'method');
  const urlText = urlExpression === undefined ? WILDCARD_SEGMENT : renderUrlText(urlExpression, checker);

  return { method: renderMethod(methodExpression, checker), urlText: joinBaseUrl(baseUrl, urlText) };
}

function findAxiosBaseUrl(expression: ts.Expression, checker: ts.TypeChecker): string | undefined {
  if (ts.isIdentifier(expression) && expression.text === AXIOS_NAME) {
    return '';
  }

  const initializer = findConstantValue(expression, checker);
  const createCall = initializer === undefined ? undefined : unwrapExpression(initializer);

  if (createCall === undefined || !ts.isCallExpression(createCall) || !ts.isPropertyAccessExpression(createCall.expression)) {
    return undefined;
  }

  const isCreate = createCall.expression.name.text === 'create' && findAxiosBaseUrl(createCall.expression.expression, checker) !== undefined;
  const baseUrlExpression = findObjectProperty(createCall.arguments[0], 'baseURL');

  if (!isCreate) {
    return undefined;
  }

  return baseUrlExpression === undefined ? '' : renderUrlText(baseUrlExpression, checker);
}

function findObjectProperty(expression: ts.Expression | undefined, propertyName: string): ts.Expression | undefined {
  const unwrapped = expression === undefined ? undefined : unwrapExpression(expression);

  if (unwrapped === undefined || !ts.isObjectLiteralExpression(unwrapped)) {
    return undefined;
  }

  const property = unwrapped.properties.find((candidate) => ts.isPropertyAssignment(candidate) && ts.isIdentifier(candidate.name) && candidate.name.text === propertyName);

  return property !== undefined && ts.isPropertyAssignment(property) ? property.initializer : undefined;
}

function renderMethod(methodExpression: ts.Expression | undefined, checker: ts.TypeChecker): string {
  return methodExpression === undefined ? 'GET' : renderUrlText(methodExpression, checker).toUpperCase();
}

function joinBaseUrl(baseUrl: string, urlText: string): string {
  if (baseUrl.length === 0 || ABSOLUTE_URL_PATTERN.test(urlText)) {
    return urlText;
  }

  return `${baseUrl.replace(/\/+$/, '')}/${urlText.replace(/^\/+/, '')}`;
}
