import ts from 'typescript';
import { listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { findGraphqlTexts, hasForwardedText } from './graphql-requests.ts';
import { findHttpTemplate, type HttpTemplate } from './http-requests.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, hasThisMarker, listMarkedParameterIndexes, replaceParameterMarkers, substituteMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { resolveReference, resolveSignature } from './symbol-resolver.ts';
import { normalizeUrlPath } from './url-text.ts';

const MAX_FORWARDER_ROUNDS = 5;
const DEFAULT_METHOD = 'GET';
const URL_PARAMETER_NAME_PATTERN = /url|uri|path|endpoint|route|resource|href/i;

export function collectRequestForwarders(declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  for (let round = 0; round < MAX_FORWARDER_ROUNDS; round++) {
    const addedCount = declaredSymbols.filter((declared) => addForwarder(declared, context)).length;

    if (addedCount === 0) {
      return;
    }
  }
}

export function findCallTemplate(call: ts.CallExpression, scope: ValueScope, context: SourceContext): HttpTemplate | undefined {
  const directTemplate = findHttpTemplate(call, scope);

  if (directTemplate !== undefined) {
    return directTemplate;
  }

  const calleeId = findCalleeId(call, context);
  const forwarderTemplate = calleeId === undefined ? undefined : context.httpForwarders.get(calleeId);

  if (forwarderTemplate === undefined) {
    return undefined;
  }

  return {
    method: substituteMarkers(forwarderTemplate.method, call, scope, DEFAULT_METHOD)[0] ?? DEFAULT_METHOD,
    urlTexts: forwarderTemplate.urlTexts.flatMap((urlText) => substituteMarkers(urlText, call, scope, WILDCARD_SEGMENT)),
  };
}

export function findCallGraphqlTexts(call: ts.CallExpression, scope: ValueScope, context: SourceContext): string[] | undefined {
  const calleeId = findCalleeId(call, context);
  const forwardedTexts = calleeId === undefined ? undefined : context.graphqlForwarders.get(calleeId);

  return forwardedTexts?.flatMap((text) => substituteMarkers(text, call, scope, WILDCARD_SEGMENT));
}

function addForwarder(declared: DeclaredSymbol, context: SourceContext): boolean {
  const scope = createValueScope(context.checker, new Map(), listParameters(declared.node));
  const isNewHttpForwarder = !context.httpForwarders.has(declared.id) && addHttpForwarder(declared, scope, context);
  const isNewGraphqlForwarder = !context.graphqlForwarders.has(declared.id) && addGraphqlForwarder(declared, scope, context);

  return isNewHttpForwarder || isNewGraphqlForwarder;
}

function addHttpForwarder(declared: DeclaredSymbol, scope: ValueScope, context: SourceContext): boolean {
  const template = findForwardedTemplate(declared.body, scope, context);

  if (template !== undefined) {
    context.httpForwarders.set(declared.id, template);
    context.forwarderNames.add(readLastNameSegment(declared.name));
  }

  return template !== undefined;
}

function addGraphqlForwarder(declared: DeclaredSymbol, scope: ValueScope, context: SourceContext): boolean {
  const texts = findForwardedGraphqlTexts(declared.body, scope, context);

  if (texts !== undefined) {
    context.graphqlForwarders.set(declared.id, texts);
    context.forwarderNames.add(readLastNameSegment(declared.name));
  }

  return texts !== undefined;
}

function findForwardedTemplate(node: ts.Node, scope: ValueScope, context: SourceContext): HttpTemplate | undefined {
  if (ts.isCallExpression(node)) {
    const template = findCallTemplate(node, scope, context);

    if (template !== undefined && template.urlTexts.some((urlText) => isForwardingUrl(urlText, scope.parameters))) {
      return template;
    }
  }

  return ts.forEachChild(node, (child) => findForwardedTemplate(child, scope, context));
}

function findForwardedGraphqlTexts(node: ts.Node, scope: ValueScope, context: SourceContext): string[] | undefined {
  const texts = findGraphqlTexts(node, scope) ?? (ts.isCallExpression(node) ? findCallGraphqlTexts(node, scope, context) : undefined);

  if (texts !== undefined && hasForwardedText(texts)) {
    return texts;
  }

  return ts.forEachChild(node, (child) => findForwardedGraphqlTexts(child, scope, context));
}

function isForwardingUrl(urlText: string, parameters: readonly ts.ParameterDeclaration[]): boolean {
  if (!hasParameterMarker(urlText)) {
    return false;
  }

  const isFullyDynamic = normalizeUrlPath(replaceParameterMarkers(urlText, WILDCARD_SEGMENT)) === undefined;
  const markedNames = listMarkedParameterIndexes(urlText).map((index) => parameters[index]?.name.getText() ?? '');

  return isFullyDynamic || hasThisMarker(urlText) || markedNames.some((name) => URL_PARAMETER_NAME_PATTERN.test(name));
}

function findCalleeId(call: ts.CallExpression, context: SourceContext): string | undefined {
  const calleeName = readCalleeName(call.expression);

  if (calleeName === undefined || !context.forwarderNames.has(calleeName)) {
    return undefined;
  }

  if (context.calleeIdsByCall.has(call)) {
    return context.calleeIdsByCall.get(call);
  }

  const calleeId = resolveCalleeId(call, context);

  context.calleeIdsByCall.set(call, calleeId);

  return calleeId;
}

function readCalleeName(callee: ts.Expression): string | undefined {
  if (ts.isIdentifier(callee)) {
    return callee.text;
  }

  return ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
}

function readLastNameSegment(name: string): string {
  return name.split('.').pop() ?? name;
}

export function resolveCalleeId(call: ts.CallExpression, context: SourceContext): string | undefined {
  const callee = call.expression;
  const isNamedCallee = ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee);
  const directResolution = isNamedCallee ? resolveReference(callee, context) : undefined;
  const resolution = directResolution?.status === 'found' ? directResolution : resolveSignature(call, context);

  return resolution.status === 'found' ? resolution.symbol.id : undefined;
}
