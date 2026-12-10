import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';

export const WILDCARD_SEGMENT = '*';

export interface ValueScope {
  checker: ts.TypeChecker;
  bindings: ReadonlyMap<string, ts.Node>;
  parameters: readonly ts.ParameterDeclaration[];
}

const MAX_VALUE_DEPTH = 8;
const MAX_CANDIDATES = 32;
const MARKER = '\u0000';
const THIS_MARKER_OWNER = 't';
const JOIN_MARKER = '\u0001';
const MARKER_PATTERN = /\u0000(\d+|t)(?:\.([^\u0000\u0001]+))?(?:\u0001([^\u0000]*))?\u0000/g;
const DEFAULT_JOIN_SEPARATOR = ',';
const FALLBACK_OPERATORS = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken]);
const ASSIGNMENT_OPERATORS = new Set([ts.SyntaxKind.EqualsToken, ts.SyntaxKind.PlusEqualsToken]);

export function createValueScope(checker: ts.TypeChecker, bindings: ReadonlyMap<string, ts.Node> = new Map(), parameters: readonly ts.ParameterDeclaration[] = []): ValueScope {
  return { checker, bindings, parameters };
}

export function renderValueText(node: ts.Node, scope: ValueScope): string {
  return renderValueTexts(node, scope)[0] ?? WILDCARD_SEGMENT;
}

export function renderValueTexts(node: ts.Node, scope: ValueScope, depth = 0): string[] {
  const current = unwrapNode(node);

  if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current) || ts.isNumericLiteral(current)) {
    return [current.text];
  }

  if (ts.isTaggedTemplateExpression(current)) {
    return renderValueTexts(current.template, scope, depth);
  }

  if (ts.isTemplateExpression(current)) {
    const spanParts = current.templateSpans.flatMap((span) => [renderValueTexts(span.expression, scope, depth), [span.literal.text]]);

    return combineParts([[current.head.text], ...spanParts]);
  }

  if (ts.isBinaryExpression(current)) {
    return renderBinaryTexts(current, scope, depth);
  }

  if (ts.isConditionalExpression(current)) {
    return renderConditionalTexts(current, scope, depth);
  }

  if (depth >= MAX_VALUE_DEPTH) {
    return [WILDCARD_SEGMENT];
  }

  return ts.isCallExpression(current) ? renderCallTexts(current, scope, depth) : renderReferenceTexts(current, scope, depth);
}

export function resolveLiteral<Literal extends ts.Node>(node: ts.Node, scope: ValueScope, isLiteral: (candidate: ts.Node) => candidate is Literal, depth = 0): Literal | undefined {
  const current = unwrapNode(node);

  if (isLiteral(current)) {
    return current;
  }

  const value = depth < MAX_VALUE_DEPTH ? findReferencedValues(current, scope)[0] : undefined;

  return value === undefined ? undefined : resolveLiteral(value, scope, isLiteral, depth + 1);
}

export function resolveLiteralCandidates<Literal extends ts.Node>(node: ts.Node, scope: ValueScope, isLiteral: (candidate: ts.Node) => candidate is Literal, depth = 0): Literal[] {
  const current = unwrapNode(node);

  if (isLiteral(current)) {
    return [current];
  }

  const values = depth < MAX_VALUE_DEPTH ? findReferencedValues(current, scope) : [];

  return [...new Set(values.flatMap((value) => resolveLiteralCandidates(value, scope, isLiteral, depth + 1)))].slice(0, MAX_CANDIDATES);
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

export function findParameterMarker(node: ts.Node | undefined, scope: ValueScope, propertyName?: string): string | undefined {
  const declaration = node === undefined ? undefined : findValueDeclaration(unwrapNode(node), scope.checker);

  if (declaration === undefined) {
    return undefined;
  }

  if (ts.isParameter(declaration)) {
    return createMarker(String(scope.parameters.indexOf(declaration)), propertyName);
  }

  return ts.isBindingElement(declaration) ? findBindingMarker(declaration, scope, propertyName) : undefined;
}

export function hasParameterMarker(text: string): boolean {
  return text.includes(MARKER);
}

export function hasThisMarker(text: string): boolean {
  return [...text.matchAll(MARKER_PATTERN)].some((match) => match[1] === THIS_MARKER_OWNER);
}

export function listMarkedParameterIndexes(text: string): number[] {
  return [...text.matchAll(MARKER_PATTERN)].filter((match) => match[1] !== THIS_MARKER_OWNER).map((match) => Number(match[1]));
}

export function replaceParameterMarkers(text: string, replacement: string): string {
  return text.replace(MARKER_PATTERN, replacement);
}

export function substituteMarkers(template: string, call: ts.CallExpression, scope: ValueScope, missingText: string): string[] {
  const parts: string[][] = [];
  let lastIndex = 0;

  for (const match of template.matchAll(MARKER_PATTERN)) {
    const owner = match[1] ?? '';

    parts.push([template.slice(lastIndex, match.index)]);
    parts.push(match[3] === undefined ? renderMarker(owner, match[2], call, scope, missingText) : renderForwardedJoin(owner, match[2], match[3], call, scope, missingText));
    lastIndex = (match.index ?? 0) + match[0].length;
  }

  parts.push([template.slice(lastIndex)]);

  return combineParts(parts);
}

function renderMarker(owner: string, propertyName: string | undefined, call: ts.CallExpression, scope: ValueScope, missingText: string): string[] {
  if (owner === THIS_MARKER_OWNER) {
    return renderReceiverMember(call, propertyName ?? '', scope, missingText);
  }

  const argument = call.arguments[Number(owner)];

  if (argument === undefined) {
    const defaultValue = findDefaultArgument(call, Number(owner), scope.checker);

    return defaultValue === undefined || propertyName !== undefined ? [missingText] : renderValueTexts(defaultValue, scope);
  }

  if (propertyName === undefined) {
    return renderValueTexts(argument, scope);
  }

  const propertyValue = findObjectPropertyValue(argument, propertyName, scope);

  if (propertyValue !== undefined) {
    return renderValueTexts(propertyValue, scope);
  }

  const marker = findParameterMarker(argument, scope, propertyName);

  return [marker ?? missingText];
}

function findDefaultArgument(call: ts.CallExpression, index: number, checker: ts.TypeChecker): ts.Expression | undefined {
  return findCalledFunction(call, checker)?.parameters[index]?.initializer;
}

function renderForwardedJoin(owner: string, propertyName: string | undefined, separator: string, call: ts.CallExpression, scope: ValueScope, missingText: string): string[] {
  const argument = owner === THIS_MARKER_OWNER ? undefined : call.arguments[Number(owner)];
  const arrayNode = argument === undefined || propertyName === undefined ? argument : findObjectPropertyValue(argument, propertyName, scope);

  if (arrayNode === undefined) {
    return [missingText];
  }

  const joined = renderJoinedTexts(arrayNode, separator, scope, 0);

  if (joined !== undefined) {
    return joined;
  }

  const marker = findParameterMarker(arrayNode, scope);

  return marker === undefined ? [missingText] : [appendJoinSeparator(marker, separator)];
}

function renderReceiverMember(call: ts.CallExpression, memberName: string, scope: ValueScope, missingText: string): string[] {
  const receiver = ts.isPropertyAccessExpression(call.expression) ? call.expression.expression : undefined;

  if (receiver === undefined || receiver.kind === ts.SyntaxKind.ThisKeyword) {
    return receiver === undefined ? [missingText] : [createMarker(THIS_MARKER_OWNER, memberName) ?? missingText];
  }

  const creation = resolveLiteral(receiver, scope, ts.isNewExpression);
  const classDeclaration = creation === undefined ? undefined : findClassDeclaration(creation.expression, scope.checker);
  const constructor = classDeclaration?.members.find(ts.isConstructorDeclaration);

  if (creation === undefined || constructor === undefined) {
    return [missingText];
  }

  const constructorBindings = new Map(constructor.parameters.flatMap((parameter, index) => {
    const argument = creation.arguments?.[index];

    return ts.isIdentifier(parameter.name) && argument !== undefined ? [[parameter.name.text, argument] as const] : [];
  }));
  const memberValues = findConstructorMemberValues(constructor, memberName);
  const constructorScope = createValueScope(scope.checker, constructorBindings);

  return memberValues.length === 0 ? [missingText] : unique(memberValues.flatMap((value) => renderValueTexts(value, constructorScope)));
}

function findConstructorMemberValues(constructor: ts.ConstructorDeclaration, memberName: string): ts.Node[] {
  const parameterProperty = constructor.parameters.find((parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === memberName && ts.getModifiers(parameter) !== undefined);

  if (parameterProperty !== undefined) {
    return [parameterProperty.name];
  }

  return constructor.body === undefined ? [] : collectThisAssignments(constructor.body, memberName);
}

function collectThisAssignments(body: ts.Node, memberName: string): ts.Node[] {
  const values: ts.Node[] = [];

  const visit = (node: ts.Node): void => {
    const isThisAssignment = ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && node.left.expression.kind === ts.SyntaxKind.ThisKeyword && node.left.name.text === memberName;

    if (isThisAssignment) {
      values.push(node.right);
    }

    ts.forEachChild(node, visit);
  };

  visit(body);

  return values;
}

function findClassDeclaration(expression: ts.Expression, checker: ts.TypeChecker): ts.ClassDeclaration | undefined {
  const symbol = checker.getSymbolAtLocation(expression);
  const resolved = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;

  return resolved?.declarations?.find(ts.isClassDeclaration);
}

function renderBinaryTexts(binary: ts.BinaryExpression, scope: ValueScope, depth: number): string[] {
  if (binary.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return combineParts([renderValueTexts(binary.left, scope, depth), renderValueTexts(binary.right, scope, depth)]);
  }

  if (!FALLBACK_OPERATORS.has(binary.operatorToken.kind)) {
    return [WILDCARD_SEGMENT];
  }

  const leftTexts = renderValueTexts(binary.left, scope, depth);

  return leftTexts.every((text) => text === WILDCARD_SEGMENT) ? renderValueTexts(binary.right, scope, depth) : leftTexts;
}

function renderConditionalTexts(conditional: ts.ConditionalExpression, scope: ValueScope, depth: number): string[] {
  const condition = evaluateCondition(conditional.condition, scope, 0);

  if (condition !== undefined) {
    return renderValueTexts(condition ? conditional.whenTrue : conditional.whenFalse, scope, depth);
  }

  return unique([...renderValueTexts(conditional.whenTrue, scope, depth), ...renderValueTexts(conditional.whenFalse, scope, depth)]);
}

function renderCallTexts(call: ts.CallExpression, scope: ValueScope, depth: number): string[] {
  if (isJoinCall(call)) {
    return renderJoinCallTexts(call, scope, depth);
  }

  const calledFunction = findCalledFunction(call, scope.checker);
  const returnedExpressions = calledFunction === undefined ? [] : listReturnedExpressions(calledFunction);

  if (calledFunction === undefined || returnedExpressions.length === 0) {
    return [WILDCARD_SEGMENT];
  }

  const calleeScope = createValueScope(scope.checker, bindArguments(calledFunction, call, scope));

  return unique(returnedExpressions.flatMap((returned) => renderValueTexts(returned, calleeScope, depth + 1)));
}

function isJoinCall(call: ts.CallExpression): call is ts.CallExpression & { expression: ts.PropertyAccessExpression } {
  return ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'join' && call.arguments.length <= 1;
}

function renderJoinCallTexts(call: ts.CallExpression & { expression: ts.PropertyAccessExpression }, scope: ValueScope, depth: number): string[] {
  const separatorArgument = call.arguments[0];
  const separator = separatorArgument === undefined ? DEFAULT_JOIN_SEPARATOR : renderValueTexts(separatorArgument, scope, depth)[0] ?? DEFAULT_JOIN_SEPARATOR;
  const receiver = call.expression.expression;
  const joined = renderJoinedTexts(receiver, separator, scope, depth);

  if (joined !== undefined) {
    return joined;
  }

  const marker = findReferenceMarker(unwrapNode(receiver), scope);

  return marker === undefined ? [WILDCARD_SEGMENT] : [appendJoinSeparator(marker, separator)];
}

function renderJoinedTexts(arrayNode: ts.Node, separator: string, scope: ValueScope, depth: number): string[] | undefined {
  const elements = listArrayElements(arrayNode, scope, depth);

  if (elements === undefined) {
    return undefined;
  }

  const parts = elements.flatMap((element, index) => (index === 0 ? [renderValueTexts(element, scope, depth + 1)] : [[separator], renderValueTexts(element, scope, depth + 1)]));

  return combineParts(parts);
}

function listArrayElements(arrayNode: ts.Node, scope: ValueScope, depth: number): ts.Node[] | undefined {
  const arrayLiteral = depth < MAX_VALUE_DEPTH ? resolveLiteral(arrayNode, scope, ts.isArrayLiteralExpression) : undefined;

  if (arrayLiteral === undefined) {
    return undefined;
  }

  const elements: ts.Node[] = [];

  for (const element of arrayLiteral.elements) {
    const spreadElements = ts.isSpreadElement(element) ? listArrayElements(element.expression, scope, depth + 1) : [element];

    if (spreadElements === undefined) {
      return undefined;
    }

    elements.push(...spreadElements);
  }

  return elements;
}

function appendJoinSeparator(marker: string, separator: string): string {
  return `${marker.slice(0, -MARKER.length)}${JOIN_MARKER}${separator}${MARKER}`;
}

function findCalledFunction(call: ts.CallExpression, checker: ts.TypeChecker): ts.SignatureDeclaration | undefined {
  const symbol = checker.getSymbolAtLocation(call.expression);
  const resolved = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
  const declaration = resolved?.valueDeclaration;

  if (declaration !== undefined && (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration))) {
    return declaration.body === undefined ? undefined : declaration;
  }

  const initializer = declaration !== undefined && (ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration)) ? declaration.initializer : undefined;
  const unwrapped = initializer === undefined ? undefined : unwrapExpression(initializer);

  return unwrapped !== undefined && (ts.isArrowFunction(unwrapped) || ts.isFunctionExpression(unwrapped)) ? unwrapped : undefined;
}

function listReturnedExpressions(calledFunction: ts.SignatureDeclaration): ts.Expression[] {
  const body = (calledFunction as ts.FunctionLikeDeclarationBase).body;

  if (body === undefined) {
    return [];
  }

  if (!ts.isBlock(body)) {
    return [body];
  }

  const returned: ts.Expression[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isReturnStatement(node) && node.expression !== undefined) {
      returned.push(node.expression);
    }

    if (!ts.isFunctionLike(node)) {
      ts.forEachChild(node, visit);
    }
  };

  ts.forEachChild(body, visit);

  return returned;
}

function bindArguments(calledFunction: ts.SignatureDeclaration, call: ts.CallExpression, scope: ValueScope): Map<string, ts.Node> {
  const bindings = new Map<string, ts.Node>();

  calledFunction.parameters.forEach((parameter, index) => {
    const argument = call.arguments[index];

    if (ts.isIdentifier(parameter.name)) {
      const value = argument === undefined ? parameter.initializer : createBindableArgument(argument, scope);

      if (value !== undefined) {
        bindings.set(parameter.name.text, value);
      }
    } else if (ts.isObjectBindingPattern(parameter.name)) {
      bindDestructuredArgument(parameter.name, argument, scope, bindings);
    }
  });

  return bindings;
}

function bindDestructuredArgument(pattern: ts.ObjectBindingPattern, argument: ts.Expression | undefined, scope: ValueScope, bindings: Map<string, ts.Node>): void {
  const argumentObject = argument === undefined ? undefined : resolveLiteral(argument, scope, ts.isObjectLiteralExpression);

  for (const element of pattern.elements) {
    const propertyName = readBindingPropertyName(element);
    const propertyValue = argumentObject === undefined || propertyName === undefined ? undefined : findPropertyValue(argumentObject, propertyName);
    const value = propertyValue ?? element.initializer;

    if (ts.isIdentifier(element.name) && value !== undefined) {
      bindings.set(element.name.text, value);
    }
  }
}

function createBindableArgument(argument: ts.Expression, scope: ValueScope): ts.Node {
  const unwrapped = unwrapExpression(argument);

  if (isSelfContainedValue(unwrapped)) {
    return unwrapped;
  }

  const literal = resolveLiteral(unwrapped, scope, isStructuredLiteral);

  return literal ?? createTextsNode(renderValueTexts(unwrapped, scope));
}

function isSelfContainedValue(node: ts.Node): boolean {
  const isKeyword = node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword;

  return isKeyword || ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isNumericLiteral(node) || isStructuredLiteral(node);
}

function isStructuredLiteral(node: ts.Node): node is ts.ObjectLiteralExpression | ts.ArrayLiteralExpression {
  return ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node);
}

function createTextsNode(texts: readonly string[]): ts.Expression {
  const [firstText, ...otherTexts] = texts.length === 0 ? [WILDCARD_SEGMENT] : texts;
  const unknownCondition = ts.factory.createIdentifier('__unknown__');

  return otherTexts.reduce<ts.Expression>((alternatives, text) => ts.factory.createConditionalExpression(unknownCondition, undefined, ts.factory.createStringLiteral(text), undefined, alternatives), ts.factory.createStringLiteral(firstText ?? WILDCARD_SEGMENT));
}

function renderReferenceTexts(node: ts.Node, scope: ValueScope, depth: number): string[] {
  const marker = findReferenceMarker(node, scope);

  if (marker !== undefined) {
    return [marker];
  }

  const values = findReferencedValues(node, scope);

  return values.length === 0 ? [WILDCARD_SEGMENT] : unique(values.flatMap((value) => renderValueTexts(value, scope, depth + 1)));
}

function findReferenceMarker(node: ts.Node, scope: ValueScope): string | undefined {
  if (ts.isIdentifier(node) && scope.bindings.has(node.text)) {
    return undefined;
  }

  if (ts.isPropertyAccessExpression(node) && node.expression.kind === ts.SyntaxKind.ThisKeyword) {
    return findThisMarker(node, scope);
  }

  if (ts.isPropertyAccessExpression(node)) {
    return findParameterMarker(node.expression, scope, node.name.text);
  }

  return ts.isIdentifier(node) || ts.isShorthandPropertyAssignment(node) ? findParameterMarker(node, scope) : undefined;
}

function findThisMarker(node: ts.PropertyAccessExpression, scope: ValueScope): string | undefined {
  const declaration = findValueDeclaration(node, scope.checker);
  const hasFixedValue = declaration !== undefined && ts.isPropertyDeclaration(declaration) && declaration.initializer !== undefined;

  return hasFixedValue ? undefined : createMarker(THIS_MARKER_OWNER, node.name.text);
}

function findReferencedValues(node: ts.Node, scope: ValueScope): ts.Node[] {
  if (ts.isIdentifier(node) && scope.bindings.has(node.text)) {
    return [scope.bindings.get(node.text) as ts.Node];
  }

  if (ts.isPropertyAccessExpression(node)) {
    const propertyValues = findOwnerPropertyValues(node.expression, node.name.text, scope);

    if (propertyValues.length > 0) {
      return propertyValues;
    }
  }

  if (ts.isElementAccessExpression(node)) {
    return findElementValues(node, scope);
  }

  const isReference = ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isShorthandPropertyAssignment(node);
  const declaration = isReference ? findValueDeclaration(node, scope.checker) : undefined;

  return declaration === undefined ? [] : readDeclaredValues(declaration, scope);
}

function findOwnerPropertyValues(ownerNode: ts.Node, propertyName: string, scope: ValueScope): ts.Node[] {
  return resolveLiteralCandidates(ownerNode, scope, ts.isObjectLiteralExpression).flatMap((owner) => {
    const propertyValue = findPropertyValue(owner, propertyName);

    return propertyValue === undefined ? [] : [propertyValue];
  });
}

function findElementValues(access: ts.ElementAccessExpression, scope: ValueScope): ts.Node[] {
  const keyTexts = renderValueTexts(access.argumentExpression, scope);
  const isKnownKey = keyTexts.length === 1 && keyTexts[0] !== WILDCARD_SEGMENT && !hasParameterMarker(keyTexts[0] ?? '');
  const owners = resolveLiteralCandidates(access.expression, scope, ts.isObjectLiteralExpression);

  if (isKnownKey) {
    return findOwnerPropertyValues(access.expression, keyTexts[0] ?? '', scope);
  }

  return owners.flatMap((owner) => owner.properties.flatMap(listPropertyValue));
}

function listPropertyValue(property: ts.ObjectLiteralElementLike): ts.Node[] {
  if (ts.isPropertyAssignment(property)) {
    return [property.initializer];
  }

  return ts.isShorthandPropertyAssignment(property) ? [property] : [];
}

function findValueDeclaration(node: ts.Node, checker: ts.TypeChecker): ts.Declaration | undefined {
  const symbol = ts.isShorthandPropertyAssignment(node) ? checker.getShorthandAssignmentValueSymbol(node) : checker.getSymbolAtLocation(node);
  const resolved = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;

  return resolved?.valueDeclaration ?? resolved?.declarations?.[0];
}

function readDeclaredValues(declaration: ts.Declaration, scope: ValueScope): ts.Node[] {
  if (ts.isVariableDeclaration(declaration)) {
    return readVariableValues(declaration, scope.checker);
  }

  if (ts.isBindingElement(declaration)) {
    return readBindingValues(declaration, scope);
  }

  if (ts.isPropertyAssignment(declaration)) {
    return [declaration.initializer];
  }

  if (ts.isPropertyDeclaration(declaration)) {
    return readClassPropertyValues(declaration);
  }

  return ts.isShorthandPropertyAssignment(declaration) ? [declaration] : [];
}

function readVariableValues(declaration: ts.VariableDeclaration, checker: ts.TypeChecker): ts.Node[] {
  const initialValues = declaration.initializer === undefined ? [] : [declaration.initializer];
  const isConst = ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0;

  if (isConst || !ts.isIdentifier(declaration.name)) {
    return initialValues;
  }

  const variableSymbol = checker.getSymbolAtLocation(declaration.name);
  const container = findContainer(declaration);
  let values: ts.Node[] = initialValues;

  for (const assignment of collectAssignments(container, variableSymbol, checker)) {
    values = assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken ? [...values, assignment.right] : [...values, ...values.map((value) => appendValue(value, assignment.right))];
  }

  return values.slice(0, MAX_CANDIDATES);
}

function readBindingValues(element: ts.BindingElement, scope: ValueScope): ts.Node[] {
  const pattern = element.parent;
  const owner = pattern.parent;

  if (!ts.isObjectBindingPattern(pattern) || !ts.isVariableDeclaration(owner) || owner.initializer === undefined) {
    return [];
  }

  if (element.dotDotDotToken !== undefined) {
    return [owner.initializer];
  }

  const propertyName = readBindingPropertyName(element);
  const propertyValue = propertyName === undefined ? undefined : findObjectPropertyValue(owner.initializer, propertyName, scope);
  const fallback = element.initializer === undefined ? [] : [element.initializer];

  return propertyValue === undefined ? fallback : [propertyValue];
}

function readClassPropertyValues(declaration: ts.PropertyDeclaration): ts.Node[] {
  if (declaration.initializer !== undefined) {
    return [declaration.initializer];
  }

  const classDeclaration = declaration.parent;
  const constructor = ts.isClassLike(classDeclaration) ? classDeclaration.members.find(ts.isConstructorDeclaration) : undefined;
  const memberName = ts.isIdentifier(declaration.name) ? declaration.name.text : undefined;

  return constructor?.body === undefined || memberName === undefined ? [] : collectThisAssignments(constructor.body, memberName);
}

function collectAssignments(container: ts.Node, variableSymbol: ts.Symbol | undefined, checker: ts.TypeChecker): ts.BinaryExpression[] {
  const assignments: ts.BinaryExpression[] = [];

  const visit = (node: ts.Node): void => {
    const isAssignment = ts.isBinaryExpression(node) && ASSIGNMENT_OPERATORS.has(node.operatorToken.kind) && ts.isIdentifier(node.left);

    if (isAssignment && variableSymbol !== undefined && checker.getSymbolAtLocation(node.left) === variableSymbol) {
      assignments.push(node);
    }

    ts.forEachChild(node, visit);
  };

  if (variableSymbol !== undefined) {
    visit(container);
  }

  return assignments;
}

function findContainer(node: ts.Node): ts.Node {
  let current = node.parent;

  while (!ts.isSourceFile(current) && !ts.isFunctionLike(current)) {
    current = current.parent;
  }

  return current;
}

function appendValue(value: ts.Node, suffix: ts.Expression): ts.Node {
  return ts.factory.createBinaryExpression(value as ts.Expression, ts.SyntaxKind.PlusToken, suffix);
}

function findBindingMarker(element: ts.BindingElement, scope: ValueScope, propertyName: string | undefined): string | undefined {
  const pattern = element.parent;
  const owner = pattern.parent;
  const isRest = element.dotDotDotToken !== undefined;
  const elementProperty = readBindingPropertyName(element);

  if (!ts.isObjectBindingPattern(pattern) || (!isRest && propertyName !== undefined)) {
    return undefined;
  }

  const forwardedProperty = isRest ? propertyName : elementProperty;

  if (ts.isParameter(owner)) {
    return createMarker(String(scope.parameters.indexOf(owner)), forwardedProperty);
  }

  return ts.isVariableDeclaration(owner) && owner.initializer !== undefined ? findParameterMarker(owner.initializer, scope, forwardedProperty) : undefined;
}

function createMarker(owner: string, propertyName: string | undefined): string | undefined {
  if (owner === '-1') {
    return undefined;
  }

  return propertyName === undefined ? `${MARKER}${owner}${MARKER}` : `${MARKER}${owner}.${propertyName}${MARKER}`;
}

function evaluateCondition(node: ts.Node, scope: ValueScope, depth: number): boolean | undefined {
  const current = unwrapNode(node);

  if (current.kind === ts.SyntaxKind.TrueKeyword || current.kind === ts.SyntaxKind.FalseKeyword) {
    return current.kind === ts.SyntaxKind.TrueKeyword;
  }

  if (ts.isPrefixUnaryExpression(current) && current.operator === ts.SyntaxKind.ExclamationToken) {
    const operand = evaluateCondition(current.operand, scope, depth);

    return operand === undefined ? undefined : !operand;
  }

  const value = depth < MAX_VALUE_DEPTH ? findReferencedValues(current, scope)[0] : undefined;

  return value === undefined ? undefined : evaluateCondition(value, scope, depth + 1);
}

function combineParts(parts: readonly string[][]): string[] {
  let combinations = [''];

  for (const candidates of parts) {
    combinations = unique(combinations.flatMap((prefix) => candidates.map((candidate) => prefix + candidate)));
  }

  return combinations;
}

function unique(texts: readonly string[]): string[] {
  return [...new Set(texts)].slice(0, MAX_CANDIDATES);
}

function unwrapNode(node: ts.Node): ts.Node {
  return ts.isExpression(node) ? unwrapExpression(node) : node;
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
