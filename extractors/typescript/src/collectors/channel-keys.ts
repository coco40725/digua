import ts from 'typescript';
import type { ChannelKeySource } from '../snapshot/snapshot-model.ts';
import { unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { hasParameterMarker, renderValueText, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { resolveSignature } from './symbol-resolver.ts';

export interface ChannelKey {
  pattern: string;
  source: ChannelKeySource;
  keyFunction?: string;
}

const DYNAMIC_KEY: ChannelKey = { pattern: WILDCARD_SEGMENT, source: 'dynamic' };

export function describeChannelKey(keyNode: ts.Node | undefined, scope: ValueScope, context: SourceContext): ChannelKey {
  if (keyNode === undefined) {
    return DYNAMIC_KEY;
  }

  const pattern = renderValueText(keyNode, scope);

  if (hasParameterMarker(pattern)) {
    const classified = classifyKeySource(keyNode, context);

    return classified.source === 'key-function' || classified.source === 'template' ? { pattern, ...classified } : { pattern, source: 'parameter' };
  }

  if (pattern === WILDCARD_SEGMENT) {
    return DYNAMIC_KEY;
  }

  return { pattern, ...classifyKeySource(keyNode, context) };
}

const MAX_VARIABLE_HOPS = 3;

function followVariable(node: ts.Node, context: SourceContext): ts.Node {
  let current = ts.isExpression(node) ? unwrapExpression(node) : node;

  for (let hop = 0; hop < MAX_VARIABLE_HOPS && ts.isIdentifier(current); hop++) {
    const declaration = context.checker.getSymbolAtLocation(current)?.valueDeclaration;

    if (declaration === undefined || !ts.isVariableDeclaration(declaration) || declaration.initializer === undefined) {
      break;
    }

    current = unwrapExpression(declaration.initializer);
  }

  return current;
}

function classifyKeySource(keyNode: ts.Node, context: SourceContext): Omit<ChannelKey, 'pattern'> {
  const expression = followVariable(keyNode, context);
  const isDirect = expression === (ts.isExpression(keyNode) ? unwrapExpression(keyNode) : keyNode);

  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return { source: isDirect ? 'literal' : 'constant' };
  }

  if (ts.isTemplateExpression(expression)) {
    return { source: 'template' };
  }

  if (ts.isCallExpression(expression)) {
    const resolution = resolveSignature(expression, context);

    return resolution.status === 'found' ? { source: 'key-function', keyFunction: resolution.symbol.id } : { source: 'key-function' };
  }

  return { source: 'constant' };
}
