import { Kind, type DocumentNode, type FragmentDefinitionNode, type SelectionSetNode } from 'graphql';
import ts from 'typescript';
import { findGraphqlLiteral, parseGraphqlDocument } from './graphql-tags.ts';
import { describeSender, type RequestOrigin } from './request-origin.ts';
import type { SourceContext } from './source-context.ts';
import { hasParameterMarker, renderValueTexts, replaceParameterMarkers, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';

const INTROSPECTION_PREFIX = '__';
const MAX_SELECTION_DEPTH = 12;
const UNKNOWN_ARGUMENT_VALUE_PATTERN = /:(\s*)\*/g;

interface OperationTarget {
  operation: 'query' | 'mutation' | 'subscription';
  rootFields: string[];
  nestedFields: string[];
}

export function findGraphqlTexts(node: ts.Node, scope: ValueScope): string[] | undefined {
  const literal = findGraphqlLiteral(node);

  return literal === undefined ? undefined : renderValueTexts(literal, scope);
}

export function emitGraphqlRequests(origin: RequestOrigin, node: ts.Node, texts: readonly string[], context: SourceContext): void {
  const { fromId } = origin;
  const evidence = context.createEvidence(node);
  const documents = texts.map(parseLenientDocument).filter((document) => document !== undefined);

  if (documents.length === 0) {
    context.builder.addUnresolved({ from: fromId, reason: 'dynamic', detail: 'GraphQL document could not be parsed', evidence });

    return;
  }

  const seenTargets = new Set<string>();
  const speculative = documents.length > 1 ? { speculative: true as const } : {};

  for (const document of documents) {
    for (const target of listOperationTargets(document)) {
      const targetKey = `${target.operation} ${target.rootFields.join(',')}`;

      if (!seenTargets.has(targetKey)) {
        seenTargets.add(targetKey);
        const nestedFields = target.nestedFields.length === 0 ? {} : { nested_fields: target.nestedFields };

        context.builder.addRequest({ from: fromId, protocol: 'graphql', operation: target.operation, root_fields: target.rootFields, ...nestedFields, ...speculative, evidence, ...describeSender(origin) });
      }
    }
  }
}

export function hasForwardedText(texts: readonly string[]): boolean {
  return texts.some(hasParameterMarker);
}

function parseLenientDocument(text: string): DocumentNode | undefined {
  const withoutMarkers = replaceParameterMarkers(text, '');

  const withNullArguments = withoutMarkers.replace(UNKNOWN_ARGUMENT_VALUE_PATTERN, ':$1null');

  return parseGraphqlDocument(withoutMarkers) ?? parseGraphqlDocument(withoutMarkers.replaceAll(WILDCARD_SEGMENT, '')) ?? parseGraphqlDocument(withNullArguments.replaceAll(WILDCARD_SEGMENT, ''));
}

function listOperationTargets(document: DocumentNode): OperationTarget[] {
  const fragmentsByName = new Map(document.definitions.filter((definition): definition is FragmentDefinitionNode => definition.kind === Kind.FRAGMENT_DEFINITION).map((fragment) => [fragment.name.value, fragment]));

  return document.definitions.flatMap((definition) => {
    if (definition.kind !== Kind.OPERATION_DEFINITION) {
      return [];
    }

    const fieldPaths = collectFieldPaths(definition.selectionSet, '', fragmentsByName, new Set(), 0);
    const rootFields = fieldPaths.filter((fieldPath) => !fieldPath.includes('.'));
    const nestedFields = fieldPaths.filter((fieldPath) => fieldPath.includes('.'));

    return rootFields.length === 0 ? [] : [{ operation: definition.operation, rootFields, nestedFields }];
  });
}

function collectFieldPaths(selectionSet: SelectionSetNode, parentPath: string, fragmentsByName: Map<string, FragmentDefinitionNode>, visitedFragments: Set<string>, depth: number): string[] {
  if (depth >= MAX_SELECTION_DEPTH) {
    return [];
  }

  const fieldPaths = selectionSet.selections.flatMap((selection) => {
    if (selection.kind === Kind.FIELD) {
      return collectFieldSelection(selection.name.value, selection.selectionSet, parentPath, fragmentsByName, visitedFragments, depth);
    }

    if (selection.kind === Kind.INLINE_FRAGMENT) {
      return collectFieldPaths(selection.selectionSet, parentPath, fragmentsByName, visitedFragments, depth + 1);
    }

    const fragment = fragmentsByName.get(selection.name.value);
    const isNewFragment = fragment !== undefined && !visitedFragments.has(selection.name.value);

    return isNewFragment ? collectFieldPaths(fragment.selectionSet, parentPath, fragmentsByName, new Set([...visitedFragments, selection.name.value]), depth + 1) : [];
  });

  return [...new Set(fieldPaths)];
}

function collectFieldSelection(fieldName: string, selectionSet: SelectionSetNode | undefined, parentPath: string, fragmentsByName: Map<string, FragmentDefinitionNode>, visitedFragments: Set<string>, depth: number): string[] {
  if (fieldName.startsWith(INTROSPECTION_PREFIX)) {
    return [];
  }

  const fieldPath = parentPath.length === 0 ? fieldName : `${parentPath}.${fieldName}`;
  const childPaths = selectionSet === undefined ? [] : collectFieldPaths(selectionSet, fieldPath, fragmentsByName, visitedFragments, depth + 1);

  return [fieldPath, ...childPaths];
}
