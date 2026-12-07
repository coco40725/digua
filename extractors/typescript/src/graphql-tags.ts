import ts from 'typescript';

const GRAPHQL_TAG_NAMES = new Set(['gql', 'graphql']);

export function findGraphqlTemplate(node: ts.Node): ts.TemplateLiteral | undefined {
  if (ts.isTaggedTemplateExpression(node) && isGraphqlTag(node.tag)) {
    return node.template;
  }

  if (ts.isCallExpression(node) && isGraphqlTag(node.expression)) {
    const firstArgument = node.arguments[0];

    return firstArgument !== undefined && ts.isTemplateLiteral(firstArgument) ? firstArgument : undefined;
  }

  return undefined;
}

export function isGraphqlDocument(node: ts.Node): boolean {
  return findGraphqlTemplate(node) !== undefined;
}

function isGraphqlTag(expression: ts.Expression): boolean {
  return ts.isIdentifier(expression) && GRAPHQL_TAG_NAMES.has(expression.text);
}
