import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { resolveModuleExport, type Resolution } from './symbol-resolver.ts';

const CONVENTION_EXPORT_NAME = 'Component';
const MAX_LOADER_DEPTH = 4;

export function collectLazyComponents(fromId: string, expression: ts.Node, context: SourceContext): void {
  for (const importCall of findImportCalls(expression, context, new Set(), 0)) {
    const moduleSpecifier = importCall.arguments[0];

    if (moduleSpecifier !== undefined) {
      listPickedExports(importCall).forEach((exportName) => recordLazyExport(fromId, importCall, resolveModuleExport(moduleSpecifier, exportName, context), context));
    }
  }
}

function recordLazyExport(fromId: string, importCall: ts.CallExpression, resolution: Resolution, context: SourceContext): void {
  if (resolution.status === 'found') {
    context.builder.addEdge({ from: fromId, to: resolution.symbol.id, kind: 'renders', resolution: 'exact', evidence: context.createEvidence(importCall) });
  } else if (resolution.status === 'missing') {
    context.builder.addUnresolved({ from: fromId, reason: 'unresolved-symbol', detail: resolution.detail, evidence: context.createEvidence(importCall) });
  }
}

function findImportCalls(node: ts.Node, context: SourceContext, visited: Set<ts.Node>, depth: number): ts.CallExpression[] {
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return [node];
  }

  if (ts.isIdentifier(node) && !isCalleeOrMemberName(node)) {
    return followLoaderName(node, context, visited, depth);
  }

  const importCalls: ts.CallExpression[] = [];

  ts.forEachChild(node, (child) => {
    importCalls.push(...findImportCalls(child, context, visited, depth));
  });

  return importCalls;
}

function followLoaderName(identifier: ts.Identifier, context: SourceContext, visited: Set<ts.Node>, depth: number): ts.CallExpression[] {
  const loaderBody = depth < MAX_LOADER_DEPTH ? findLoaderBody(identifier, context) : undefined;

  if (loaderBody === undefined || visited.has(loaderBody)) {
    return [];
  }

  visited.add(loaderBody);

  return findImportCalls(loaderBody, context, visited, depth + 1);
}

function findLoaderBody(identifier: ts.Identifier, context: SourceContext): ts.Node | undefined {
  const symbol = context.checker.getSymbolAtLocation(identifier);
  const isAlias = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0;
  const target = isAlias ? context.checker.getAliasedSymbol(symbol) : symbol;
  const declaration = target?.declarations?.find((candidate) => context.isAnalyzedFile(candidate.getSourceFile()));

  if (declaration !== undefined && ts.isVariableDeclaration(declaration)) {
    return declaration.initializer;
  }

  return declaration !== undefined && ts.isFunctionDeclaration(declaration) ? declaration.body : undefined;
}

function isCalleeOrMemberName(identifier: ts.Identifier): boolean {
  const parent = identifier.parent;

  if (ts.isCallExpression(parent) && parent.expression === identifier) {
    return true;
  }

  return ts.isPropertyAccessExpression(parent) && parent.name === identifier;
}

function listPickedExports(importCall: ts.CallExpression): string[] {
  const consumer = findConsumer(importCall);

  if (ts.isPropertyAccessExpression(consumer.parent) && consumer.parent.name.text === 'then') {
    const callback = findThenCallback(consumer.parent);

    return callback === undefined ? [] : listCallbackPicks(callback);
  }

  if (ts.isVariableDeclaration(consumer.parent) && ts.isObjectBindingPattern(consumer.parent.name)) {
    return listBindingPicks(consumer.parent.name);
  }

  return [CONVENTION_EXPORT_NAME];
}

function findConsumer(importCall: ts.CallExpression): ts.Node {
  let current: ts.Node = importCall;

  while (ts.isParenthesizedExpression(current.parent) || ts.isAwaitExpression(current.parent) || ts.isAsExpression(current.parent)) {
    current = current.parent;
  }

  return current;
}

function findThenCallback(thenAccess: ts.PropertyAccessExpression): ts.ArrowFunction | ts.FunctionExpression | undefined {
  const call = thenAccess.parent;
  const callback = ts.isCallExpression(call) && call.expression === thenAccess && call.arguments[0] !== undefined ? unwrapExpression(call.arguments[0]) : undefined;

  return callback !== undefined && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) ? callback : undefined;
}

function listCallbackPicks(callback: ts.ArrowFunction | ts.FunctionExpression): string[] {
  const parameter = callback.parameters[0];

  if (parameter === undefined) {
    return [];
  }

  if (ts.isObjectBindingPattern(parameter.name)) {
    return listBindingPicks(parameter.name);
  }

  return ts.isIdentifier(parameter.name) ? [...new Set(listMemberReads(callback.body, parameter.name.text))] : [];
}

function listMemberReads(node: ts.Node, ownerName: string): string[] {
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === ownerName) {
    return [node.name.text];
  }

  const names: string[] = [];

  ts.forEachChild(node, (child) => {
    names.push(...listMemberReads(child, ownerName));
  });

  return names;
}

function listBindingPicks(pattern: ts.ObjectBindingPattern): string[] {
  return pattern.elements.flatMap((element) => {
    const name = element.propertyName ?? element.name;

    return ts.isIdentifier(name) ? [name.text] : [];
  });
}
