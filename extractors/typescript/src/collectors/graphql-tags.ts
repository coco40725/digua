import { parse, type DocumentNode } from 'graphql';
import ts from 'typescript';

const GRAPHQL_TAG_NAMES = new Set(['gql', 'graphql']);
const OPERATION_START_PATTERN = /^\s*(?:query|mutation|subscription)\b\s*[A-Za-z_({]/;

export function findGraphqlLiteral(node: ts.Node): ts.TemplateLiteral | ts.StringLiteral | undefined {
  if (ts.isTaggedTemplateExpression(node) && isGraphqlTag(node.tag)) {
    return node.template;
  }

  if (ts.isCallExpression(node) && isGraphqlTag(node.expression)) {
    const firstArgument = node.arguments[0];

    return firstArgument !== undefined && ts.isTemplateLiteral(firstArgument) ? firstArgument : undefined;
  }

  return isUntaggedOperation(node) ? node : undefined;
}

export function isGraphqlDocument(node: ts.Node): boolean {
  return findGraphqlLiteral(node) !== undefined;
}

export function readGraphqlText(literal: ts.TemplateLiteral | ts.StringLiteral): string {
  if (ts.isStringLiteral(literal) || ts.isNoSubstitutionTemplateLiteral(literal)) {
    return literal.text;
  }

  const spanTexts = literal.templateSpans.map((span) => span.literal.text);

  return [literal.head.text, ...spanTexts].join('\n');
}

export function parseGraphqlDocument(text: string): DocumentNode | undefined {
  try {
    return parse(text);
  } catch {
    return undefined;
  }
}

function isUntaggedOperation(node: ts.Node): node is ts.TemplateLiteral | ts.StringLiteral {
  const isLiteral = ts.isStringLiteral(node) || ts.isTemplateLiteral(node);

  if (!isLiteral || ts.isTaggedTemplateExpression(node.parent)) {
    return false;
  }

  const text = readGraphqlText(node);

  if (!OPERATION_START_PATTERN.test(text)) {
    return false;
  }

  return ts.isTemplateExpression(node) ? hasBalancedBraces(text) : parseGraphqlDocument(text) !== undefined;
}

function hasBalancedBraces(text: string): boolean {
  let openCount = 0;

  for (const character of text) {
    openCount += character === '{' ? 1 : character === '}' ? -1 : 0;

    if (openCount < 0) {
      return false;
    }
  }

  return openCount === 0 && text.includes('{');
}

function isGraphqlTag(expression: ts.Expression): boolean {
  return ts.isIdentifier(expression) && GRAPHQL_TAG_NAMES.has(expression.text);
}
