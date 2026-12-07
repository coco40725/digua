import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';

export const WILDCARD_SEGMENT = '*';

export interface ValueScope {
  checker: ts.TypeChecker;
  bindings: ReadonlyMap<string, ts.Node>;
  parameters: readonly ts.ParameterDeclaration[];
}

const MAX_VALUE_DEPTH = 8;
const FALLBACK_OPERATORS = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken]);
const MARKER = '\u0000';
const MARKER_PATTERN = /\u0000(\d+)(?:\.([^\u0000]+))?\u0000/g;

export function createValueScope(checker: ts.TypeChecker, bindings: ReadonlyMap<string, ts.Node> = new Map(), parameters: readonly ts.ParameterDeclaration[] = []): ValueScope {
  return { checker, bindings, parameters };
}

export function renderValueText(node: ts.Node, scope: ValueScope, depth = 0): string {
  const current = ts.isExpression(node) ? unwrapExpression(node) : node;

  if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) {
    return current.text;
  }

  if (ts.isTemplateExpression(current)) {
    const spanTexts = current.templateSpans.map((span) => renderValueText(span.expression, scope, depth) + span.literal.text);

    return current.head.text + spanTexts.join('');
  }

  if (ts.isBinaryExpression(current) && current.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return renderValueText(current.left, scope, depth) + renderValueText(current.right, scope, depth);
  }

  if (ts.isConditionalExpression(current)) {
    return renderValueText(chooseBranch(current, scope), scope, depth);
  }

  if (ts.isBinaryExpression(current) && FALLBACK_OPERATORS.has(current.operatorToken.kind)) {
    const leftText = renderValueText(current.left, scope, depth);

    return leftText === WILDCARD_SEGMENT ? renderValueText(current.right, scope, depth) : leftText;
  }

  return depth < MAX_VALUE_DEPTH ? renderReferenceText(current, scope, depth) : WILDCARD_SEGMENT;
}

export function resolveLiteral<Literal extends ts.Node>(node: ts.Node, scope: ValueScope, isLiteral: (candidate: ts.Node) => candidate is Literal, depth = 0): Literal | undefined {
  const current = ts.isExpression(node) ? unwrapExpression(node) : node;

  if (isLiteral(current)) {
    return current;
  }

  const value = depth < MAX_VALUE_DEPTH ? findReferencedValue(current, scope) : undefined;

  return value === undefined ? undefined : resolveLiteral(value, scope, isLiteral, depth + 1);
}

export function findPropertyValue(objectLiteral: ts.ObjectLiteralExpression, propertyName: string): ts.Node | undefined {
  const property = objectLiteral.properties.find((candidate) => readPropertyName(candidate) === propertyName);

  if (property !== undefined && ts.isPropertyAssignment(property)) {
    return property.initializer;
  }

  return property !== undefined && ts.isShorthandPropertyAssignment(property) ? property : undefined;
}

export function findObjectPropertyValue(node: ts.Node | undefined, propertyName: string, scope: ValueScope): ts.Node | undefined {
  const objectLiteral = node === undefined ? undefined : resolveLiteral(node, scope, ts.isObjectLiteralExpression);

  return objectLiteral === undefined ? undefined : findPropertyValue(objectLiteral, propertyName);
}

export function findConstantValue(node: ts.Node, scope: ValueScope): ts.Node | undefined {
  return findReferencedValue(ts.isExpression(node) ? unwrapExpression(node) : node, scope);
}

export function findParameterMarker(node: ts.Node | undefined, scope: ValueScope, propertyName?: string): string | undefined {
  const declaration = node === undefined ? undefined : findValueDeclaration(node, scope.checker);

  if (declaration === undefined) {
    return undefined;
  }

  if (ts.isParameter(declaration)) {
    return createMarker(scope.parameters.indexOf(declaration), propertyName);
  }

  return ts.isBindingElement(declaration) && propertyName === undefined ? findBindingMarker(declaration, scope) : undefined;
}

export function hasParameterMarker(text: string): boolean {
  return text.includes(MARKER);
}

export function listMarkedParameterIndexes(text: string): number[] {
  return [...text.matchAll(MARKER_PATTERN)].map((match) => Number(match[1]));
}

export function replaceParameterMarkers(text: string, replacement: string): string {
  return text.replace(MARKER_PATTERN, replacement);
}

export function substituteParameterMarkers(template: string, callArguments: readonly ts.Expression[], scope: ValueScope, missingText: string): string {
  return template.replace(MARKER_PATTERN, (_match, indexText: string, propertyName: string | undefined) => {
    const argument = callArguments[Number(indexText)];

    if (propertyName === undefined) {
      return argument === undefined ? missingText : renderValueText(argument, scope);
    }

    const propertyValue = findObjectPropertyValue(argument, propertyName, scope);

    if (propertyValue !== undefined) {
      return renderValueText(propertyValue, scope);
    }

    return findParameterMarker(argument, scope, propertyName) ?? missingText;
  });
}

function renderReferenceText(node: ts.Node, scope: ValueScope, depth: number): string {
  const marker = findReferenceMarker(node, scope);

  if (marker !== undefined) {
    return marker;
  }

  const value = findReferencedValue(node, scope);

  return value === undefined ? WILDCARD_SEGMENT : renderValueText(value, scope, depth + 1);
}

function findReferenceMarker(node: ts.Node, scope: ValueScope): string | undefined {
  if (ts.isIdentifier(node) && scope.bindings.has(node.text)) {
    return undefined;
  }

  if (ts.isPropertyAccessExpression(node)) {
    return findParameterMarker(node.expression, scope, node.name.text);
  }

  return ts.isIdentifier(node) || ts.isShorthandPropertyAssignment(node) ? findParameterMarker(node, scope) : undefined;
}

function findReferencedValue(node: ts.Node, scope: ValueScope): ts.Node | undefined {
  if (ts.isIdentifier(node) && scope.bindings.has(node.text)) {
    return scope.bindings.get(node.text);
  }

  if (ts.isPropertyAccessExpression(node)) {
    const ownerValue = findObjectPropertyValue(node.expression, node.name.text, scope);

    if (ownerValue !== undefined) {
      return ownerValue;
    }
  }

  const declaration = ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isShorthandPropertyAssignment(node) ? findValueDeclaration(node, scope.checker) : undefined;

  return declaration === undefined ? undefined : readDeclaredValue(declaration);
}

function findValueDeclaration(node: ts.Node, checker: ts.TypeChecker): ts.Declaration | undefined {
  const symbol = ts.isShorthandPropertyAssignment(node) ? checker.getShorthandAssignmentValueSymbol(node) : checker.getSymbolAtLocation(node);
  const resolved = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;

  return resolved?.valueDeclaration ?? resolved?.declarations?.[0];
}

function readDeclaredValue(declaration: ts.Declaration): ts.Node | undefined {
  if (ts.isVariableDeclaration(declaration) && isConstDeclaration(declaration)) {
    return declaration.initializer;
  }

  if (ts.isPropertyAssignment(declaration)) {
    return declaration.initializer;
  }

  return ts.isShorthandPropertyAssignment(declaration) ? declaration : undefined;
}

function findBindingMarker(element: ts.BindingElement, scope: ValueScope): string | undefined {
  const pattern = element.parent;
  const parameter = pattern.parent;

  if (!ts.isObjectBindingPattern(pattern) || !ts.isParameter(parameter)) {
    return undefined;
  }

  const propertyName = readBindingPropertyName(element);

  return propertyName === undefined ? undefined : createMarker(scope.parameters.indexOf(parameter), propertyName);
}

function createMarker(parameterIndex: number, propertyName: string | undefined): string | undefined {
  if (parameterIndex < 0) {
    return undefined;
  }

  return propertyName === undefined ? `${MARKER}${parameterIndex}${MARKER}` : `${MARKER}${parameterIndex}.${propertyName}${MARKER}`;
}

function chooseBranch(conditional: ts.ConditionalExpression, scope: ValueScope): ts.Expression {
  return evaluateCondition(conditional.condition, scope, 0) === true ? conditional.whenTrue : conditional.whenFalse;
}

function evaluateCondition(node: ts.Node, scope: ValueScope, depth: number): boolean | undefined {
  const current = ts.isExpression(node) ? unwrapExpression(node) : node;

  if (current.kind === ts.SyntaxKind.TrueKeyword || current.kind === ts.SyntaxKind.FalseKeyword) {
    return current.kind === ts.SyntaxKind.TrueKeyword;
  }

  if (ts.isPrefixUnaryExpression(current) && current.operator === ts.SyntaxKind.ExclamationToken) {
    const operand = evaluateCondition(current.operand, scope, depth);

    return operand === undefined ? undefined : !operand;
  }

  const value = depth < MAX_VALUE_DEPTH ? findReferencedValue(current, scope) : undefined;

  return value === undefined ? undefined : evaluateCondition(value, scope, depth + 1);
}

function readPropertyName(property: ts.ObjectLiteralElementLike): string | undefined {
  const name = property.name;

  if (name === undefined) {
    return undefined;
  }

  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? name.text : undefined;
}

function readBindingPropertyName(element: ts.BindingElement): string | undefined {
  const name = element.propertyName ?? element.name;

  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;
}

function isConstDeclaration(declaration: ts.VariableDeclaration): boolean {
  return ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0;
}
