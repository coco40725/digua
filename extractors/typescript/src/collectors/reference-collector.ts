import ts from 'typescript';
import { isValueSymbol } from './declared-symbol.ts';
import { findPickedExports } from './import-picks.ts';
import { findCalledInterfaceMember } from './interface-members.ts';
import type { SourceContext } from './source-context.ts';
import { findPropertyValue, resolveLiteral, createValueScope } from './static-values.ts';
import { resolveModuleExport, resolveReference, resolveSignature, type Resolution } from './symbol-resolver.ts';

type Bindings = ReadonlyMap<string, ts.Node>;

const NO_BINDINGS: Bindings = new Map();
const DEFAULT_EXPORT_NAME = 'default';

export function collectReferences(fromId: string, body: ts.Node, context: SourceContext): void {
  walkReferences(body, fromId, context, NO_BINDINGS);
}

export function collectRenderedComponents(fromId: string, expression: ts.Node, context: SourceContext, bindings: Bindings): void {
  if (ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)) {
    recordResolution(fromId, expression, resolveBoundReference(expression, context, bindings), 'renders', context);

    return;
  }

  walkReferences(expression, fromId, context, bindings);
}

function resolveBoundReference(node: ts.Node, context: SourceContext, bindings: Bindings): Resolution {
  const boundValue = findBoundValue(node, context, bindings);

  return resolveReference(boundValue ?? node, context);
}

function findBoundValue(node: ts.Node, context: SourceContext, bindings: Bindings): ts.Node | undefined {
  if (bindings.size === 0) {
    return undefined;
  }

  if (ts.isIdentifier(node)) {
    return bindings.get(node.text);
  }

  const owner = ts.isPropertyAccessExpression(node) ? findBoundValue(node.expression, context, bindings) : undefined;
  const ownerObject = owner === undefined ? undefined : resolveLiteral(owner, createValueScope(context.checker, bindings), ts.isObjectLiteralExpression);

  return ownerObject === undefined || !ts.isPropertyAccessExpression(node) ? undefined : findPropertyValue(ownerObject, node.name.text);
}

function walkReferences(node: ts.Node, fromId: string, context: SourceContext, bindings: Bindings): void {
  if (isTypeOnly(node)) {
    return;
  }

  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    walkCall(node, fromId, context, bindings);

    return;
  }

  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    recordResolution(fromId, node, resolveBoundReference(node.tagName, context, bindings), 'renders', context);
    walkReferences(node.attributes, fromId, context, bindings);

    return;
  }

  if (isValueReference(node)) {
    walkValueReference(node, fromId, context, bindings);

    return;
  }

  ts.forEachChild(node, (child) => walkReferences(child, fromId, context, bindings));
}

function walkCall(call: ts.CallExpression | ts.NewExpression, fromId: string, context: SourceContext, bindings: Bindings): void {
  const callee = call.expression;

  if (ts.isCallExpression(call) && callee.kind === ts.SyntaxKind.ImportKeyword && call.arguments[0] !== undefined) {
    recordImportedExports(fromId, call, call.arguments[0], context);

    return;
  }
  const isNamedCallee = ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee);
  const directResolution = isNamedCallee ? resolveReference(callee, context) : undefined;
  const resolution = directResolution === undefined || directResolution.status === 'outside' ? resolveSignature(call, context) : directResolution;
  const interfaceMemberId = resolution.status === 'outside' ? findCalledInterfaceMember(callee, context) : undefined;

  if (interfaceMemberId === undefined) {
    recordResolution(fromId, call, resolution, 'calls', context);
  } else {
    context.interfaceCalls.push({ from: fromId, to: interfaceMemberId, kind: 'calls', resolution: 'exact', evidence: context.createEdgeEvidence(call) });
  }

  if (ts.isPropertyAccessExpression(callee)) {
    walkReferences(callee.expression, fromId, context, bindings);
  } else if (!ts.isIdentifier(callee)) {
    walkReferences(callee, fromId, context, bindings);
  }

  for (const argument of call.arguments ?? []) {
    walkReferences(argument, fromId, context, bindings);
  }
}

function recordImportedExports(fromId: string, importCall: ts.CallExpression, moduleSpecifier: ts.Expression, context: SourceContext): void {
  const exportNames = findPickedExports(importCall) ?? [DEFAULT_EXPORT_NAME];

  for (const exportName of exportNames) {
    recordResolution(fromId, importCall, resolveModuleExport(moduleSpecifier, exportName, context), 'renders', context);
  }
}

function walkValueReference(node: ts.Identifier | ts.PropertyAccessExpression | ts.ShorthandPropertyAssignment, fromId: string, context: SourceContext, bindings: Bindings): void {
  const resolution = resolveReference(node, context);

  if (resolution.status === 'found' && resolution.symbol.kind !== 'constructor') {
    const isOperation = resolution.symbol.kind === 'operation';

    context.builder.addEdge({
      from: fromId,
      to: resolution.symbol.id,
      kind: isValueSymbol(resolution.symbol) ? 'references' : 'calls',
      resolution: isOperation ? 'exact' : 'delegate',
      evidence: context.createEdgeEvidence(node),
    });
  }

  if (ts.isPropertyAccessExpression(node)) {
    walkReferences(node.expression, fromId, context, bindings);
  }
}

function recordResolution(fromId: string, node: ts.Node, resolution: Resolution, kind: 'calls' | 'renders', context: SourceContext): void {
  if (resolution.status === 'found') {
    context.builder.addEdge({ from: fromId, to: resolution.symbol.id, kind, resolution: 'exact', evidence: context.createEdgeEvidence(node) });
  } else if (resolution.status === 'missing') {
    context.builder.addUnresolved({ from: fromId, reason: 'unresolved-symbol', detail: resolution.detail, evidence: context.createEvidence(node) });
  }
}

function isValueReference(node: ts.Node): node is ts.Identifier | ts.PropertyAccessExpression | ts.ShorthandPropertyAssignment {
  if (ts.isShorthandPropertyAssignment(node) || ts.isPropertyAccessExpression(node)) {
    return true;
  }

  return ts.isIdentifier(node) && !isDeclarationName(node);
}

function isDeclarationName(identifier: ts.Identifier): boolean {
  const parent = identifier.parent;

  return 'name' in parent && parent.name === identifier;
}

function isTypeOnly(node: ts.Node): boolean {
  return ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportDeclaration(node) || ts.isHeritageClause(node);
}
