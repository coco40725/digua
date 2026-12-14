import ts from 'typescript';
import { findPickedExports } from './import-picks.ts';
import type { SourceContext } from './source-context.ts';
import { resolveModuleExport, type Resolution } from './symbol-resolver.ts';

const CONVENTION_EXPORT_NAME = 'Component';
const MAX_LOADER_DEPTH = 4;

export function collectLazyComponents(fromId: string, expression: ts.Node, context: SourceContext): void {
  for (const importCall of findImportCalls(expression, context, new Set(), 0)) {
    const moduleSpecifier = importCall.arguments[0];

    if (moduleSpecifier !== undefined) {
      (findPickedExports(importCall) ?? [CONVENTION_EXPORT_NAME]).forEach((exportName) => recordLazyExport(fromId, importCall, resolveModuleExport(moduleSpecifier, exportName, context), context));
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
