import ts from 'typescript';
import { findEnclosingDeclaredSymbol, listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { describeChannelKey } from './channel-keys.ts';
import { findCallTouch, type PlatformTouch } from './platform-touch.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, substituteMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { resolveSignature } from './symbol-resolver.ts';

export interface ForwardedTouch {
  touch: PlatformTouch;
  keyTemplate: string;
}

const MAX_FORWARDER_ROUNDS = 5;

export function collectChannelForwarders(declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  for (let round = 0; round < MAX_FORWARDER_ROUNDS; round++) {
    const addedCount = declaredSymbols.filter((declared) => addForwarder(declared, context)).length;

    if (addedCount === 0) {
      return;
    }
  }
}

export function isOwnedBy(node: ts.Node, ownerId: string, context: SourceContext): boolean {
  return findEnclosingDeclaredSymbol(node, context.toRelativePath(node.getSourceFile()))?.id === ownerId;
}

export function listForwardedCallTouches(call: ts.CallExpression, scope: ValueScope, context: SourceContext): { callee: string; calleeId: string; forwarded: ForwardedTouch; patterns: string[] }[] {
  const resolution = resolveSignature(call, context);
  const forwardedTouches = resolution.status === 'found' ? context.channelForwarders.get(resolution.symbol.id) : undefined;

  if (resolution.status !== 'found' || forwardedTouches === undefined) {
    return [];
  }

  return forwardedTouches.map((forwarded) => ({ callee: resolution.symbol.name, calleeId: resolution.symbol.id, forwarded, patterns: substituteMarkers(forwarded.keyTemplate, call, scope, WILDCARD_SEGMENT) }));
}

function addForwarder(declared: DeclaredSymbol, context: SourceContext): boolean {
  if (context.channelForwarders.has(declared.id)) {
    return false;
  }

  const scope = createValueScope(context.checker, new Map(), listParameters(declared.node));
  const forwardedTouches: ForwardedTouch[] = [];

  collectForwardedTouches(declared.body, declared.id, scope, context, forwardedTouches);

  if (forwardedTouches.length > 0) {
    context.channelForwarders.set(declared.id, forwardedTouches);
  }

  return forwardedTouches.length > 0;
}

function collectForwardedTouches(node: ts.Node, ownerId: string, scope: ValueScope, context: SourceContext, forwardedTouches: ForwardedTouch[]): void {
  if (ts.isCallExpression(node) && isOwnedBy(node, ownerId, context)) {
    forwardedTouches.push(...listDirectForwards(node, scope, context), ...listIndirectForwards(node, scope, context));
  }

  ts.forEachChild(node, (child) => collectForwardedTouches(child, ownerId, scope, context, forwardedTouches));
}

function listDirectForwards(call: ts.CallExpression, scope: ValueScope, context: SourceContext): ForwardedTouch[] {
  const touch = findCallTouch(call, context.checker);
  const key = touch?.keyNode === undefined ? undefined : describeChannelKey(touch.keyNode, scope, context);

  return touch === undefined || key === undefined || !hasParameterMarker(key.pattern) ? [] : [{ touch, keyTemplate: key.pattern }];
}

function listIndirectForwards(call: ts.CallExpression, scope: ValueScope, context: SourceContext): ForwardedTouch[] {
  return listForwardedCallTouches(call, scope, context).flatMap(({ forwarded, patterns }) => patterns.filter(hasParameterMarker).map((keyTemplate) => ({ touch: forwarded.touch, keyTemplate })));
}
