import ts from 'typescript';
import type { ChannelKeySource, ChannelKind, ChannelTouch } from '../snapshot/snapshot-model.ts';
import { listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { describeChannelKey, type ChannelKey } from './channel-keys.ts';
import { isOwnedBy, listForwardedCallTouches } from './channel-forwarders.ts';
import { listHandlerTargets } from './event-handlers.ts';
import { classifyEventName, findCallTouch, findPropertyTouch, type PlatformTouch } from './platform-touch.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, replaceParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';

export function collectChannelTouches(declared: DeclaredSymbol, context: SourceContext): void {
  const scope = createValueScope(context.checker, new Map(), listParameters(declared.node));

  walkTouches(declared.body, declared.id, scope, context);
}

function walkTouches(node: ts.Node, ownerId: string, scope: ValueScope, context: SourceContext): void {
  if (ts.isCallExpression(node) && isOwnedBy(node, ownerId, context)) {
    collectCall(node, ownerId, scope, context);
  } else if (ts.isPropertyAccessExpression(node) && isOwnedBy(node, ownerId, context)) {
    const touch = findPropertyTouch(node, context.checker);

    if (touch !== undefined) {
      emitTouch(ownerId, touch, node, scope, context);
    }
  }

  ts.forEachChild(node, (child) => walkTouches(child, ownerId, scope, context));
}

function collectCall(call: ts.CallExpression, ownerId: string, scope: ValueScope, context: SourceContext): void {
  const touch = findCallTouch(call, context.checker);

  if (touch !== undefined) {
    emitTouch(ownerId, touch, call, scope, context);
  }

  for (const { callee, calleeId, forwarded, patterns } of listForwardedCallTouches(call, scope, context)) {
    const api = `${forwarded.touch.api} via ${callee}`;

    patterns.forEach((pattern) => emitKeyedTouch(ownerId, { ...forwarded.touch, api, via: calleeId }, { pattern: replaceParameterMarkers(pattern, WILDCARD_SEGMENT), source: 'parameter' }, call, context));
  }
}

function emitTouch(ownerId: string, touch: PlatformTouch, node: ts.Node, scope: ValueScope, context: SourceContext): void {
  const key: ChannelKey = touch.fixedKey === undefined ? describeChannelKey(touch.keyNode, scope, context) : { pattern: touch.fixedKey, source: touch.isLibrary === true ? 'library' : 'literal' };
  const pattern = hasParameterMarker(key.pattern) ? replaceParameterMarkers(key.pattern, WILDCARD_SEGMENT) : key.pattern;

  emitKeyedTouch(ownerId, touch, { ...key, pattern }, node, context);
}

function emitKeyedTouch(ownerId: string, touch: PlatformTouch & { via?: string }, key: ChannelKey, node: ts.Node, context: SourceContext): void {
  const kind = resolveKind(touch, key.pattern);

  if (kind === undefined) {
    return;
  }

  const handlers = listHandlerTargets(touch.handlerNode, context);
  const entry: ChannelTouch = {
    from: ownerId,
    kind,
    op: touch.op,
    api: touch.api,
    channel: describeChannel(touch.area, key.pattern),
    key_source: describeKeySource(touch, key.source),
    ...(key.keyFunction === undefined ? {} : { key_function: key.keyFunction }),
    ...(touch.via === undefined ? {} : { via: touch.via }),
    ...(handlers.length === 0 ? {} : { handlers }),
    evidence: context.createEvidence(node),
  };

  context.builder.addChannelTouch(entry);
}

function resolveKind(touch: PlatformTouch, pattern: string): ChannelKind | undefined {
  if (touch.area !== 'event' || touch.kind !== 'event') {
    return touch.kind;
  }

  return classifyEventName(pattern === WILDCARD_SEGMENT ? undefined : pattern);
}

function describeChannel(area: string, pattern: string): string {
  if (area === 'navigator.onLine' || area === 'serviceWorker') {
    return area;
  }

  return `${area}:${pattern}`;
}

function describeKeySource(touch: PlatformTouch, source: ChannelKeySource): ChannelKeySource {
  return touch.isLibrary === true ? 'library' : source;
}
