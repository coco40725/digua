import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';

export const WILDCARD_SEGMENT = '*';

const MAX_CONSTANT_DEPTH = 4;

export function renderUrlText(expression: ts.Expression, checker: ts.TypeChecker, depth = 0): string {
  const unwrapped = unwrapExpression(expression);

  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return unwrapped.text;
  }

  if (ts.isTemplateExpression(unwrapped)) {
    const spanTexts = unwrapped.templateSpans.map((span) => renderUrlText(span.expression, checker, depth) + span.literal.text);

    return unwrapped.head.text + spanTexts.join('');
  }

  if (ts.isBinaryExpression(unwrapped) && unwrapped.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return renderUrlText(unwrapped.left, checker, depth) + renderUrlText(unwrapped.right, checker, depth);
  }

  const constantValue = depth < MAX_CONSTANT_DEPTH ? findConstantValue(unwrapped, checker) : undefined;

  return constantValue === undefined ? WILDCARD_SEGMENT : renderUrlText(constantValue, checker, depth + 1);
}

export function normalizeUrlPath(urlText: string): string | undefined {
  const withoutOrigin = urlText.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '');
  const withoutQuery = withoutOrigin.split(/[?#]/)[0] ?? '';
  const segments = withoutQuery
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => (segment.includes(WILDCARD_SEGMENT) ? WILDCARD_SEGMENT : segment));

  if (segments.every((segment) => segment === WILDCARD_SEGMENT) && segments.length > 0) {
    return undefined;
  }

  return `/${segments.join('/')}`;
}

export function findConstantValue(expression: ts.Expression, checker: ts.TypeChecker): ts.Expression | undefined {
  if (!ts.isIdentifier(expression) && !ts.isPropertyAccessExpression(expression)) {
    return undefined;
  }

  const symbol = checker.getSymbolAtLocation(expression);
  const resolved = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
  const declaration = resolved?.valueDeclaration;

  if (declaration !== undefined && ts.isVariableDeclaration(declaration) && isConstDeclaration(declaration)) {
    return declaration.initializer;
  }

  return declaration !== undefined && ts.isPropertyAssignment(declaration) ? declaration.initializer : undefined;
}

function isConstDeclaration(declaration: ts.VariableDeclaration): boolean {
  return ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0;
}
