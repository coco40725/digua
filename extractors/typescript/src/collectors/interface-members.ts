import ts from 'typescript';
import { findDeclaredSymbol, findEnclosingDeclaredSymbol, unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { resolveReference, type Resolution } from './symbol-resolver.ts';

type ImplementingMember = ts.ObjectLiteralElementLike | ts.ClassElement;

type ImplementationResolution = 'exact' | 'structural';

export function findInterfaceMemberId(declaration: ts.Node, context: SourceContext): string | undefined {
  const isMember = ts.isMethodSignature(declaration) || ts.isPropertySignature(declaration);
  const ownerName = isMember ? readOwnerName(declaration.parent) : undefined;
  const memberName = isMember ? readMemberName(declaration.name) : undefined;

  if (ownerName === undefined || memberName === undefined || !context.isAnalyzedFile(declaration.getSourceFile())) {
    return undefined;
  }

  return `ts:${context.toRelativePath(declaration.getSourceFile())}:${ownerName}.${memberName}`;
}

export function findCalledInterfaceMember(callee: ts.Expression, context: SourceContext): string | undefined {
  const symbol = ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee) ? context.checker.getSymbolAtLocation(callee) : undefined;

  return symbol?.declarations?.map((declaration) => findInterfaceMemberId(declaration, context)).find((id) => id !== undefined);
}

export function collectImplementations(sourceFile: ts.SourceFile, context: SourceContext): void {
  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement)) {
      statement.declarationList.declarations.forEach((declaration) => linkObjectImplementation(declaration, context));
    } else if (ts.isClassDeclaration(statement)) {
      linkClassImplementation(statement, context);
    }
  }

  linkContextualObjects(sourceFile, context);
}

function linkContextualObjects(node: ts.Node, context: SourceContext): void {
  if (ts.isObjectLiteralExpression(node) && !isTopLevelInitializer(node)) {
    const contextualType = context.checker.getContextualType(node);

    if (contextualType !== undefined) {
      node.properties.forEach((member) => linkMember(member, contextualType, 'structural', context));
    }
  }

  ts.forEachChild(node, (child) => linkContextualObjects(child, context));
}

function isTopLevelInitializer(objectLiteral: ts.ObjectLiteralExpression): boolean {
  let current: ts.Node = objectLiteral.parent;

  while (ts.isSatisfiesExpression(current) || ts.isParenthesizedExpression(current) || ts.isAsExpression(current)) {
    current = current.parent;
  }

  return ts.isVariableDeclaration(current) && ts.isVariableStatement(current.parent.parent) && ts.isSourceFile(current.parent.parent.parent);
}

function linkObjectImplementation(declaration: ts.VariableDeclaration, context: SourceContext): void {
  const initializer = declaration.initializer;
  const objectLiteral = initializer === undefined ? undefined : unwrapExpression(initializer);

  if (initializer === undefined || objectLiteral === undefined || !ts.isObjectLiteralExpression(objectLiteral)) {
    return;
  }

  const typeNodes = [declaration.type, ...listSatisfiedTypes(initializer)].filter((typeNode) => typeNode !== undefined);

  for (const typeNode of typeNodes) {
    linkMembers(objectLiteral.properties, typeNode, 'structural', context);
  }
}

function linkClassImplementation(declaration: ts.ClassDeclaration, context: SourceContext): void {
  const implementedTypes = (declaration.heritageClauses ?? []).filter((clause) => clause.token === ts.SyntaxKind.ImplementsKeyword).flatMap((clause) => clause.types);

  for (const typeNode of implementedTypes) {
    linkMembers(declaration.members, typeNode, 'exact', context);
  }
}

function listSatisfiedTypes(expression: ts.Expression): ts.TypeNode[] {
  const typeNodes: ts.TypeNode[] = [];

  for (let current = expression; ts.isSatisfiesExpression(current) || ts.isParenthesizedExpression(current) || ts.isAsExpression(current); current = current.expression) {
    if (ts.isSatisfiesExpression(current)) {
      typeNodes.push(current.type);
    }
  }

  return typeNodes;
}

function linkMembers(members: readonly ImplementingMember[], typeNode: ts.TypeNode, resolution: ImplementationResolution, context: SourceContext): void {
  const implementedType = context.checker.getTypeFromTypeNode(typeNode);

  for (const member of members) {
    linkMember(member, implementedType, resolution, context);
  }
}

function linkMember(member: ImplementingMember, implementedType: ts.Type, resolution: ImplementationResolution, context: SourceContext): void {
  const memberName = member.name === undefined ? undefined : readMemberName(member.name);
  const property = memberName === undefined ? undefined : implementedType.getProperty(memberName);
  const interfaceIds = property === undefined || !isCallable(property, context) ? [] : listInterfaceMemberIds(property, context);
  const implementationId = interfaceIds.length === 0 ? undefined : (findImplementationId(member, context) ?? findInlineOwnerId(member, context));

  if (implementationId !== undefined) {
    interfaceIds.forEach((interfaceId) => context.builder.addEdge({ from: interfaceId, to: implementationId, kind: 'implements', resolution, evidence: context.createEvidence(member) }));
  }
}

function findInlineOwnerId(member: ImplementingMember, context: SourceContext): string | undefined {
  return hasInlineBody(member) ? findEnclosingDeclaredSymbol(member, context.toRelativePath(member.getSourceFile()))?.id : undefined;
}

function hasInlineBody(member: ImplementingMember): boolean {
  if (ts.isMethodDeclaration(member)) {
    return member.body !== undefined;
  }

  const value = ts.isPropertyAssignment(member) ? unwrapExpression(member.initializer) : undefined;

  return value !== undefined && (ts.isArrowFunction(value) || ts.isFunctionExpression(value));
}

function isCallable(property: ts.Symbol, context: SourceContext): boolean {
  return context.checker.getTypeOfSymbol(property).getCallSignatures().length > 0;
}

function listInterfaceMemberIds(property: ts.Symbol, context: SourceContext): string[] {
  return (property.declarations ?? []).map((declaration) => findInterfaceMemberId(declaration, context)).filter((id) => id !== undefined);
}

function findImplementationId(member: ImplementingMember, context: SourceContext): string | undefined {
  if (ts.isShorthandPropertyAssignment(member)) {
    return readFoundId(resolveReference(member, context));
  }

  const value = ts.isPropertyAssignment(member) ? unwrapExpression(member.initializer) : undefined;

  if (value !== undefined && (ts.isIdentifier(value) || ts.isPropertyAccessExpression(value))) {
    return readFoundId(resolveReference(value, context));
  }

  return findDeclaredSymbol(member, context.toRelativePath(member.getSourceFile()))?.id;
}

function readFoundId(resolution: Resolution): string | undefined {
  return resolution.status === 'found' ? resolution.symbol.id : undefined;
}

function readOwnerName(owner: ts.Node): string | undefined {
  if (ts.isInterfaceDeclaration(owner)) {
    return owner.name.text;
  }

  return ts.isTypeLiteralNode(owner) && ts.isTypeAliasDeclaration(owner.parent) ? owner.parent.name.text : undefined;
}

function readMemberName(name: ts.PropertyName): string | undefined {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isPrivateIdentifier(name) ? name.text : undefined;
}
