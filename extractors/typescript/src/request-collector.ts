import ts from 'typescript';
import { collectGraphqlRequest } from './graphql-requests.ts';
import { findCallTemplate } from './http-forwarders.ts';
import { emitHttpRequest } from './http-requests.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, replaceParameterMarkers, substituteParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';

const DEFAULT_METHOD = 'GET';

export function collectRequests(fromId: string, body: ts.Node, context: SourceContext, parameters: readonly ts.ParameterDeclaration[]): void {
  walkRequests(fromId, body, context, createValueScope(context.checker, new Map(), parameters));
}

function walkRequests(fromId: string, node: ts.Node, context: SourceContext, scope: ValueScope): void {
  if (collectGraphqlRequest(fromId, node, context)) {
    return;
  }

  const template = ts.isCallExpression(node) ? findCallTemplate(node, scope, context) : undefined;

  const isForwardedByCaller = context.httpForwarders.has(fromId) && template !== undefined && hasParameterMarker(template.urlText);

  if (template !== undefined && ts.isCallExpression(node) && !isForwardedByCaller) {
    const method = substituteParameterMarkers(template.method, [], scope, DEFAULT_METHOD);

    emitHttpRequest(fromId, node, { method, urlText: replaceParameterMarkers(template.urlText, WILDCARD_SEGMENT) }, context);
  }

  ts.forEachChild(node, (child) => walkRequests(fromId, child, context, scope));
}
