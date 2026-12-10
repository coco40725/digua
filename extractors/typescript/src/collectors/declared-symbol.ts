import ts from 'typescript';
import type { SymbolKind } from '../snapshot/snapshot-model.ts';
import { isGraphqlDocument } from './graphql-tags.ts';

export interface DeclaredSymbol {
  id: string;
  name: string;
  kind: SymbolKind;
  node: ts.Node;
  body: ts.Node;
}

type ClassMember = ts.MethodDeclaration | ts.ConstructorDeclaration | ts.AccessorDeclaration | ts.PropertyDeclaration;

const DEFAULT_EXPORT_NAME = 'default';

export function listDeclaredSymbols(sourceFile: ts.SourceFile, relativePath: string): DeclaredSymbol[] {
  return sourceFile.statements
    .flatMap(listCandidateDeclarations)
    .map((candidate) => findDeclaredSymbol(candidate, relativePath))
    .filter((symbol): symbol is DeclaredSymbol => symbol !== undefined);
}

export function findDeclaredSymbol(declaration: ts.Node, relativePath: string): DeclaredSymbol | undefined {
  if (ts.isFunctionDeclaration(declaration)) {
    return describeFunction(declaration, relativePath);
  }

  if (ts.isVariableDeclaration(declaration)) {
    return describeVariable(declaration, relativePath);
  }

  if (isObjectMember(declaration)) {
    return describeObjectMember(declaration, relativePath);
  }

  if (isClassMember(declaration) || ts.isClassDeclaration(declaration)) {
    return describeClassMember(declaration, relativePath);
  }

  if (ts.isExportAssignment(declaration)) {
    return describeExportAssignment(declaration, relativePath);
  }

  return ts.isArrowFunction(declaration) || ts.isFunctionExpression(declaration) ? describeFunctionValue(declaration, relativePath) : undefined;
}

function listCandidateDeclarations(statement: ts.Statement): ts.Node[] {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.flatMap((declaration) => [declaration, ...listObjectMembers(declaration)]);
  }

  if (ts.isClassDeclaration(statement)) {
    return [...statement.members];
  }

  return [statement];
}

function listObjectMembers(declaration: ts.VariableDeclaration): ts.Node[] {
  const initializer = declaration.initializer === undefined ? undefined : unwrapExpression(declaration.initializer);

  return initializer !== undefined && ts.isObjectLiteralExpression(initializer) ? [...initializer.properties] : [];
}

function describeFunction(declaration: ts.FunctionDeclaration, relativePath: string): DeclaredSymbol | undefined {
  if (declaration.body === undefined || !ts.isSourceFile(declaration.parent)) {
    return undefined;
  }

  return createSymbol(relativePath, declaration.name?.text ?? DEFAULT_EXPORT_NAME, declaration, 'function');
}

function describeVariable(declaration: ts.VariableDeclaration, relativePath: string): DeclaredSymbol | undefined {
  const initializer = declaration.initializer === undefined ? undefined : unwrapExpression(declaration.initializer);

  if (initializer === undefined || !ts.isIdentifier(declaration.name) || !isTopLevelVariable(declaration)) {
    return undefined;
  }

  if (isGraphqlDocument(initializer)) {
    return createSymbol(relativePath, declaration.name.text, declaration, 'operation');
  }

  return isFunctionValue(initializer) || isInitializedValue(initializer) ? createSymbol(relativePath, declaration.name.text, declaration, 'function') : undefined;
}

function isInitializedValue(initializer: ts.Expression): boolean {
  return isNameReference(initializer) || containsInitializationCall(initializer);
}

function isNameReference(expression: ts.Expression): boolean {
  if (ts.isIdentifier(expression)) {
    return expression.text !== 'undefined';
  }

  return (ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression)) && isNameReference(unwrapExpression(expression.expression));
}

function containsInitializationCall(node: ts.Node): boolean {
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    return true;
  }

  if (ts.isFunctionLike(node) || ts.isClassLike(node)) {
    return false;
  }

  return ts.forEachChild(node, (child) => (containsInitializationCall(child) ? true : undefined)) ?? false;
}

function describeObjectMember(member: ts.PropertyAssignment | ts.MethodDeclaration, relativePath: string): DeclaredSymbol | undefined {
  const owner = member.parent.parent;
  const memberName = readPropertyName(member.name);

  if (!ts.isVariableDeclaration(owner) || !ts.isIdentifier(owner.name) || !isTopLevelVariable(owner) || memberName === undefined) {
    return undefined;
  }

  const name = `${owner.name.text}.${memberName}`;

  if (ts.isMethodDeclaration(member)) {
    return member.body === undefined ? undefined : createSymbol(relativePath, name, member, 'function');
  }

  const value = unwrapExpression(member.initializer);

  if (isGraphqlDocument(value)) {
    return createSymbol(relativePath, name, member, 'operation');
  }

  return isFunctionLike(value) ? createSymbol(relativePath, name, member, 'function') : undefined;
}

function describeClassMember(member: ClassMember | ts.ClassDeclaration, relativePath: string): DeclaredSymbol | undefined {
  const resolvedMember = ts.isClassDeclaration(member) ? member.members.find(isRenderMethod) : member;
  const owner = resolvedMember?.parent;

  if (resolvedMember === undefined || owner === undefined || !ts.isClassDeclaration(owner) || !ts.isSourceFile(owner.parent)) {
    return undefined;
  }

  const className = owner.name?.text ?? DEFAULT_EXPORT_NAME;

  return describeOwnedClassMember(resolvedMember as ClassMember, className, relativePath);
}

function describeOwnedClassMember(member: ClassMember, className: string, relativePath: string): DeclaredSymbol | undefined {
  if (ts.isConstructorDeclaration(member)) {
    return member.body === undefined ? undefined : createSymbol(relativePath, `${className}.constructor`, member, 'constructor');
  }

  const memberName = readPropertyName(member.name);

  if (memberName === undefined || !hasClassMemberBody(member)) {
    return undefined;
  }

  if (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) {
    const accessorPrefix = ts.isGetAccessorDeclaration(member) ? 'get_' : 'set_';

    return createSymbol(relativePath, `${className}.${accessorPrefix}${memberName}`, member, 'accessor');
  }

  return createSymbol(relativePath, `${className}.${memberName}`, member, 'method');
}

function describeExportAssignment(declaration: ts.ExportAssignment, relativePath: string): DeclaredSymbol | undefined {
  const expression = unwrapExpression(declaration.expression);

  return isFunctionValue(expression) ? createSymbol(relativePath, DEFAULT_EXPORT_NAME, declaration, 'function') : undefined;
}

function describeFunctionValue(value: ts.ArrowFunction | ts.FunctionExpression, relativePath: string): DeclaredSymbol | undefined {
  let owner: ts.Node = value.parent;

  while (isTransparentWrapper(owner)) {
    owner = owner.parent;
  }

  return findDeclaredSymbol(owner, relativePath);
}

function createSymbol(relativePath: string, name: string, node: ts.Node, kind: SymbolKind): DeclaredSymbol {
  const isComponent = kind !== 'operation' && kind !== 'constructor' && looksLikeComponent(name) && containsJsx(node);

  return { id: `ts:${relativePath}:${name}`, name, kind: isComponent ? 'component' : kind, node, body: node };
}

function looksLikeComponent(name: string): boolean {
  const lastSegment = name.split('.').pop() ?? '';

  return lastSegment === DEFAULT_EXPORT_NAME || lastSegment === 'render' || /^[A-Z]/.test(lastSegment);
}

function containsJsx(node: ts.Node): boolean {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
    return true;
  }

  return ts.forEachChild(node, (child) => (containsJsx(child) ? true : undefined)) ?? false;
}

export function isValueSymbol(symbol: DeclaredSymbol): boolean {
  if (symbol.kind === 'operation') {
    return true;
  }

  const initializer = ts.isVariableDeclaration(symbol.node) ? symbol.node.initializer : undefined;

  return initializer !== undefined && !isFunctionValue(unwrapExpression(initializer));
}

function isFunctionValue(expression: ts.Expression): boolean {
  if (isFunctionLike(expression)) {
    return true;
  }

  return ts.isCallExpression(expression) && expression.arguments.some((argument) => isFunctionLike(unwrapExpression(argument)));
}

function isFunctionLike(expression: ts.Expression): boolean {
  return ts.isArrowFunction(expression) || ts.isFunctionExpression(expression);
}

function isTransparentWrapper(node: ts.Node): boolean {
  return ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isCallExpression(node);
}

function isTopLevelVariable(declaration: ts.VariableDeclaration): boolean {
  const statement = declaration.parent.parent;

  return ts.isVariableStatement(statement) && ts.isSourceFile(statement.parent);
}

function isObjectMember(node: ts.Node): node is ts.PropertyAssignment | ts.MethodDeclaration {
  return (ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node)) && ts.isObjectLiteralExpression(node.parent);
}

function isClassMember(node: ts.Node): node is ClassMember {
  const isMemberKind = ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node) || ts.isPropertyDeclaration(node);

  return isMemberKind && ts.isClassDeclaration(node.parent);
}

function isRenderMethod(member: ts.ClassElement): boolean {
  return ts.isMethodDeclaration(member) && readPropertyName(member.name) === 'render';
}

function hasClassMemberBody(member: ts.MethodDeclaration | ts.AccessorDeclaration | ts.PropertyDeclaration): boolean {
  if (ts.isPropertyDeclaration(member)) {
    return member.initializer !== undefined && isFunctionLike(unwrapExpression(member.initializer));
  }

  return member.body !== undefined;
}

function readPropertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }

  return undefined;
}

export function listParameters(node: ts.Node): readonly ts.ParameterDeclaration[] {
  const functionNode = findFunctionNode(node);

  return functionNode === undefined ? [] : functionNode.parameters;
}

export function findEnclosingDeclaredSymbol(node: ts.Node, relativePath: string): DeclaredSymbol | undefined {
  for (let current: ts.Node | undefined = node.parent; current !== undefined && !ts.isSourceFile(current); current = current.parent) {
    const declared = ts.isArrowFunction(current) || ts.isFunctionExpression(current) ? undefined : findDeclaredSymbol(current, relativePath);

    if (declared !== undefined) {
      return declared;
    }
  }

  return undefined;
}

export function findFunctionNode(node: ts.Node): ts.SignatureDeclaration | undefined {
  if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) {
    return node;
  }

  const value = ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node) ? node.initializer : ts.isExportAssignment(node) ? node.expression : undefined;
  const unwrapped = value === undefined ? undefined : unwrapExpression(value);

  if (unwrapped !== undefined && (ts.isArrowFunction(unwrapped) || ts.isFunctionExpression(unwrapped))) {
    return unwrapped;
  }

  const wrappedFunction = unwrapped !== undefined && ts.isCallExpression(unwrapped) ? unwrapped.arguments.map(unwrapExpression).find((argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument)) : undefined;

  return wrappedFunction as ts.ArrowFunction | ts.FunctionExpression | undefined;
}

export function unwrapExpression(expression: ts.Expression): ts.Expression {
  let current = expression;

  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression;
  }

  return current;
}
