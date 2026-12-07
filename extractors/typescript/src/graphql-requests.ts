import { Kind, type DocumentNode } from 'graphql';
import ts from 'typescript';
import { findGraphqlLiteral, parseGraphqlDocument } from './graphql-tags.ts';
import type { SourceContext } from './source-context.ts';
import { hasParameterMarker, renderValueTexts, replaceParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';

const TYPENAME_FIELD = '__typename';

export function findGraphqlTexts(node: ts.Node, scope: ValueScope): string[] | undefined {
  const literal = findGraphqlLiteral(node);

  return literal === undefined ? undefined : renderValueTexts(literal, scope);
}

export function emitGraphqlRequests(fromId: string, node: ts.Node, texts: readonly string[], context: SourceContext): void {
  const evidence = context.createEvidence(node);
  const documents = texts.map(parseLenientDocument).filter((document) => document !== undefined);

  if (documents.length === 0) {
    context.buffer.addUnresolved({ from: fromId, reason: 'dynamic', detail: 'GraphQL document could not be parsed', evidence });

    return;
  }

  const seenTargets = new Set<string>();

  for (const document of documents) {
    for (const target of listOperationTargets(document)) {
      const targetKey = `${target.operation} ${target.rootFields.join(',')}`;

      if (!seenTargets.has(targetKey)) {
        seenTargets.add(targetKey);
        context.buffer.addRequest({ from: fromId, protocol: 'graphql', operation: target.operation, root_fields: target.rootFields, evidence });
      }
    }
  }
}

export function hasForwardedText(texts: readonly string[]): boolean {
  return texts.some(hasParameterMarker);
}

function parseLenientDocument(text: string): DocumentNode | undefined {
  const withoutMarkers = replaceParameterMarkers(text, '');

  return parseGraphqlDocument(withoutMarkers) ?? parseGraphqlDocument(withoutMarkers.replaceAll(WILDCARD_SEGMENT, ''));
}

function listOperationTargets(document: DocumentNode): { operation: 'query' | 'mutation' | 'subscription'; rootFields: string[] }[] {
  return document.definitions.flatMap((definition) => {
    if (definition.kind !== Kind.OPERATION_DEFINITION) {
      return [];
    }

    const rootFields = definition.selectionSet.selections.flatMap((selection) => (selection.kind === Kind.FIELD && selection.name.value !== TYPENAME_FIELD ? [selection.name.value] : []));

    return rootFields.length === 0 ? [] : [{ operation: definition.operation, rootFields }];
  });
}
