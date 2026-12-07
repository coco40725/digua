import ts from 'typescript';
import { listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { findHttpTemplate, type HttpTemplate } from './http-requests.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, listMarkedParameterIndexes, replaceParameterMarkers, substituteParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { normalizeUrlPath } from './url-text.ts';
import { resolveReference, resolveSignature } from './symbol-resolver.ts';

const MAX_FORWARDER_ROUNDS = 5;
const DEFAULT_METHOD = 'GET';
const URL_PARAMETER_NAME_PATTERN = /url|uri|path|endpoint|route|resource|href/i;

export function collectHttpForwarders(declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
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

  const forwarderTemplate = findForwarderTemplate(call, context);

  if (forwarderTemplate === undefined) {
    return undefined;
  }

  return {
    method: substituteParameterMarkers(forwarderTemplate.method, call.arguments, scope, DEFAULT_METHOD),
    urlText: substituteParameterMarkers(forwarderTemplate.urlText, call.arguments, scope, WILDCARD_SEGMENT),
  };
}

function addForwarder(declared: DeclaredSymbol, context: SourceContext): boolean {
  const parameters = listParameters(declared.node);

  if (parameters.length === 0 || context.httpForwarders.has(declared.id)) {
    return false;
  }

  const scope = createValueScope(context.checker, new Map(), parameters);
  const template = findForwardedTemplate(declared.body, scope, context);

  if (template !== undefined) {
    context.httpForwarders.set(declared.id, template);
  }

  return template !== undefined;
}

function findForwardedTemplate(node: ts.Node, scope: ValueScope, context: SourceContext): HttpTemplate | undefined {
  if (ts.isCallExpression(node)) {
    const template = findCallTemplate(node, scope, context);

    if (template !== undefined && isForwardingTemplate(template, scope.parameters)) {
      return template;
    }
  }

  return ts.forEachChild(node, (child) => findForwardedTemplate(child, scope, context));
}

function isForwardingTemplate(template: HttpTemplate, parameters: readonly ts.ParameterDeclaration[]): boolean {
  if (!hasParameterMarker(template.urlText)) {
    return false;
  }

  const isFullyDynamic = normalizeUrlPath(replaceParameterMarkers(template.urlText, WILDCARD_SEGMENT)) === undefined;
  const markedNames = listMarkedParameterIndexes(template.urlText).map((index) => parameters[index]?.name.getText() ?? '');

  return isFullyDynamic || markedNames.some((name) => URL_PARAMETER_NAME_PATTERN.test(name));
}

function findForwarderTemplate(call: ts.CallExpression, context: SourceContext): HttpTemplate | undefined {
  const callee = call.expression;
  const isNamedCallee = ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee);
  const directResolution = isNamedCallee ? resolveReference(callee, context) : undefined;
  const resolution = directResolution?.status === 'found' ? directResolution : resolveSignature(call, context);

  return resolution.status === 'found' ? context.httpForwarders.get(resolution.symbol.id) : undefined;
}
