import ts from 'typescript';
import { collectGraphqlRequest } from './graphql-requests.ts';
import { collectHttpRequest } from './http-requests.ts';
import type { SourceContext } from './source-context.ts';

export function collectRequests(fromId: string, body: ts.Node, context: SourceContext): void {
  if (collectGraphqlRequest(fromId, body, context)) {
    return;
  }

  if (ts.isCallExpression(body)) {
    collectHttpRequest(fromId, body, context);
  }

  ts.forEachChild(body, (child) => collectRequests(fromId, child, context));
}
