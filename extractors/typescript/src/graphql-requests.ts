import { Kind } from 'graphql';
import ts from 'typescript';
import { findGraphqlLiteral, parseGraphqlDocument, readGraphqlText } from './graphql-tags.ts';
import type { SourceContext } from './source-context.ts';

const TYPENAME_FIELD = '__typename';

export function collectGraphqlRequest(fromId: string, node: ts.Node, context: SourceContext): boolean {
  const literal = findGraphqlLiteral(node);

  if (literal === undefined) {
    return false;
  }

  const evidence = context.createEvidence(node);
  const document = parseGraphqlDocument(readGraphqlText(literal));

  if (document === undefined) {
    context.buffer.addUnresolved({ from: fromId, reason: 'dynamic', detail: 'GraphQL document could not be parsed', evidence });

    return true;
  }

  for (const definition of document.definitions) {
    if (definition.kind !== Kind.OPERATION_DEFINITION) {
      continue;
    }

    const rootFields = definition.selectionSet.selections
      .filter((selection) => selection.kind === Kind.FIELD && selection.name.value !== TYPENAME_FIELD)
      .map((selection) => (selection.kind === Kind.FIELD ? selection.name.value : ''));

    if (rootFields.length === 0) {
      continue;
    }

    context.buffer.addRequest({ from: fromId, protocol: 'graphql', operation: definition.operation, root_fields: rootFields, evidence });
  }

  return true;
}
