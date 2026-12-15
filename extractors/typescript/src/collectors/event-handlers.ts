import ts from 'typescript';
import { findFunctionNode, unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { resolveReference, resolveSignature } from './symbol-resolver.ts';

const MAX_LOCAL_DEPTH = 3;

export function listHandlerTargets(handlerNode: ts.Node | undefined, context: SourceContext): string[] {
  if (handlerNode === undefined) {
    return [];
  }

  const targets = new Set<string>();

  collectHandler(handlerNode, context, targets, 0);

  return [...targets];
}

export function listBodyCallTargets(body: ts.Node, context: SourceContext): string[] {
  const targets = new Set<string>();

  collectCalls(body, context, targets, 0);

  return [...targets];
}

function collectHandler(node: ts.Node, context: SourceContext, targets: Set<string>, depth: number): void {
  const expression = ts.isExpression(node) ? unwrapExpression(node) : node;

  if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) {
    collectCalls(expression.body, context, targets, depth);

    return;
  }

  const resolution = resolveReference(expression, context);

  if (resolution.status === 'found') {
    targets.add(resolution.symbol.id);

    return;
  }

  const localFunction = depth < MAX_LOCAL_DEPTH && ts.isExpression(expression) ? findLocalFunction(expression, context) : undefined;

  if (localFunction?.body !== undefined) {
    collectCalls(localFunction.body, context, targets, depth + 1);
  }
}

function collectCalls(body: ts.Node, context: SourceContext, targets: Set<string>, depth: number): void {
  if (ts.isCallExpression(body)) {
    collectCall(body, context, targets, depth);
  }

  ts.forEachChild(body, (child) => collectCalls(child, context, targets, depth));
}

function collectCall(call: ts.CallExpression, context: SourceContext, targets: Set<string>, depth: number): void {
  const resolution = resolveSignature(call, context);

  if (resolution.status === 'found') {
    targets.add(resolution.symbol.id);

    return;
  }

  const localFunction = depth < MAX_LOCAL_DEPTH ? findLocalFunction(unwrapExpression(call.expression), context) : undefined;

  if (localFunction?.body !== undefined) {
    collectCalls(localFunction.body, context, targets, depth + 1);
  }
}

function findLocalFunction(expression: ts.Expression, context: SourceContext): ts.SignatureDeclaration & { body?: ts.Node } | undefined {
  const declaration = ts.isIdentifier(expression) ? context.checker.getSymbolAtLocation(expression)?.valueDeclaration : undefined;

  return declaration === undefined ? undefined : (findFunctionNode(declaration) as (ts.SignatureDeclaration & { body?: ts.Node }) | undefined);
}
