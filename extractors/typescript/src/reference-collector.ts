import ts from 'typescript';
import type { SourceContext } from './source-context.ts';
import { resolveDefaultExport, resolveReference, resolveSignature, type Resolution } from './symbol-resolver.ts';

export function collectReferences(fromId: string, body: ts.Node, context: SourceContext): void {
  walkReferences(body, fromId, context);
}

export function collectRenderedComponents(fromId: string, expression: ts.Node, context: SourceContext): void {
  if (ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)) {
    recordResolution(fromId, expression, resolveReference(expression, context), 'renders', context);

    return;
  }

  walkReferences(expression, fromId, context);
}

function walkReferences(node: ts.Node, fromId: string, context: SourceContext): void {
  if (isTypeOnly(node)) {
    return;
  }

  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    walkCall(node, fromId, context);

    return;
  }

  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    recordResolution(fromId, node.tagName, resolveReference(node.tagName, context), 'renders', context);
    walkReferences(node.attributes, fromId, context);

    return;
  }

  if (isValueReference(node)) {
    walkValueReference(node, fromId, context);

    return;
  }

  ts.forEachChild(node, (child) => walkReferences(child, fromId, context));
}

function walkCall(call: ts.CallExpression | ts.NewExpression, fromId: string, context: SourceContext): void {
  const callee = call.expression;

  if (callee.kind === ts.SyntaxKind.ImportKeyword && call.arguments?.[0] !== undefined) {
    recordResolution(fromId, call, resolveDefaultExport(call.arguments[0], context), 'renders', context);

    return;
  }
  const isNamedCallee = ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee);
  const directResolution = isNamedCallee ? resolveReference(callee, context) : undefined;
  const resolution = directResolution === undefined || directResolution.status === 'outside' ? resolveSignature(call, context) : directResolution;

  recordResolution(fromId, call, resolution, 'calls', context);

  if (ts.isPropertyAccessExpression(callee)) {
    walkReferences(callee.expression, fromId, context);
  } else if (!ts.isIdentifier(callee)) {
    walkReferences(callee, fromId, context);
  }

  for (const argument of call.arguments ?? []) {
    walkReferences(argument, fromId, context);
  }
}

function walkValueReference(node: ts.Identifier | ts.PropertyAccessExpression | ts.ShorthandPropertyAssignment, fromId: string, context: SourceContext): void {
  const resolution = resolveReference(node, context);

  if (resolution.status === 'found' && resolution.symbol.kind !== 'constructor') {
    const isOperation = resolution.symbol.kind === 'operation';

    context.buffer.addEdge({
      from: fromId,
      to: resolution.symbol.id,
      kind: 'calls',
      resolution: isOperation ? 'exact' : 'delegate',
      evidence: context.createEvidence(node),
    });
  }

  if (ts.isPropertyAccessExpression(node)) {
    walkReferences(node.expression, fromId, context);
  }
}

function recordResolution(fromId: string, node: ts.Node, resolution: Resolution, kind: 'calls' | 'renders', context: SourceContext): void {
  if (resolution.status === 'found') {
    context.buffer.addEdge({ from: fromId, to: resolution.symbol.id, kind, resolution: 'exact', evidence: context.createEvidence(node) });
  } else if (resolution.status === 'missing') {
    context.buffer.addUnresolved({ from: fromId, reason: 'unresolved-symbol', detail: resolution.detail, evidence: context.createEvidence(node) });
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
