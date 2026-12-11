import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import { resolveCalleeId } from './request-forwarders.ts';
import type { SourceContext } from './source-context.ts';
import { resolveReference } from './symbol-resolver.ts';

export function findForwarderId(call: ts.CallExpression, context: SourceContext): string | undefined {
  const calleeId = context.calleeIdsByCall.get(call);

  return calleeId !== undefined && (context.httpForwarders.has(calleeId) || context.graphqlForwarders.has(calleeId)) ? calleeId : undefined;
}

export function findLiteralSender(literal: ts.Node, context: SourceContext): string | undefined {
  if (ts.isCallExpression(literal)) {
    return resolveCalleeId(literal, context);
  }

  const call = literal.parent;
  const isArgument = ts.isCallExpression(call) && call.arguments.some((argument) => unwrapExpression(argument) === literal);

  return isArgument ? resolveCalleeId(call, context) : undefined;
}

export function recordDocumentSenders(call: ts.CallExpression, context: SourceContext): void {
  const documentIds = call.arguments.map((argument) => findDocumentId(unwrapExpression(argument), context)).filter((documentId) => documentId !== undefined);
  const senderId = documentIds.length === 0 ? undefined : resolveCalleeId(call, context);

  if (senderId === undefined) {
    return;
  }

  for (const documentId of documentIds) {
    context.builder.addRequestSender(documentId, senderId);
  }
}

function findDocumentId(argument: ts.Expression, context: SourceContext): string | undefined {
  if (!ts.isIdentifier(argument) && !ts.isPropertyAccessExpression(argument)) {
    return undefined;
  }

  const resolution = resolveReference(argument, context);

  return resolution.status === 'found' && resolution.symbol.kind === 'operation' ? resolution.symbol.id : undefined;
}
