import ts from 'typescript';
import { emitGraphqlRequests, findGraphqlTexts, hasForwardedText } from './graphql-requests.ts';
import { emitHttpRequest } from './http-requests.ts';
import type { RequestOrigin } from './request-origin.ts';
import { findCallGraphqlTexts, findCallTemplate } from './request-forwarders.ts';
import { findForwarderId, findLiteralSender, recordDocumentSenders } from './request-senders.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, hasParameterMarker, replaceParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';

const DEFAULT_METHOD = 'GET';

export function collectRequests(fromId: string, body: ts.Node, context: SourceContext, parameters: readonly ts.ParameterDeclaration[]): void {
  walkRequests(fromId, body, context, createValueScope(context.checker, new Map(), parameters));
}

function walkRequests(fromId: string, node: ts.Node, context: SourceContext, scope: ValueScope): void {
  const graphqlTexts = findGraphqlTexts(node, scope);

  if (graphqlTexts !== undefined) {
    emitGraphqlUnlessForwarded({ fromId, senderId: findLiteralSender(node, context) }, node, graphqlTexts, context);

    return;
  }

  if (ts.isCallExpression(node)) {
    collectCallRequests(fromId, node, context, scope);
  }

  ts.forEachChild(node, (child) => walkRequests(fromId, child, context, scope));
}

function collectCallRequests(fromId: string, call: ts.CallExpression, context: SourceContext, scope: ValueScope): void {
  const template = findCallTemplate(call, scope, context);
  const forwardedGraphqlTexts = findCallGraphqlTexts(call, scope, context);
  const senderId = findForwarderId(call, context);

  recordDocumentSenders(call, context);

  if (forwardedGraphqlTexts !== undefined) {
    emitGraphqlUnlessForwarded({ fromId, senderId }, call, forwardedGraphqlTexts, context);
  }

  const isForwardedByCaller = context.httpForwarders.has(fromId) && template !== undefined && template.urlTexts.some(hasParameterMarker);

  if (template !== undefined && !isForwardedByCaller) {
    const method = hasParameterMarker(template.method) ? DEFAULT_METHOD : template.method;
    const urlTexts = template.urlTexts.map((urlText) => replaceParameterMarkers(urlText, WILDCARD_SEGMENT));

    emitHttpRequest({ fromId, senderId }, call, { method, urlTexts }, context);
  }
}

function emitGraphqlUnlessForwarded(origin: RequestOrigin, node: ts.Node, texts: readonly string[], context: SourceContext): void {
  if (context.graphqlForwarders.has(origin.fromId) && hasForwardedText(texts)) {
    return;
  }

  emitGraphqlRequests(origin, node, texts, context);
}
