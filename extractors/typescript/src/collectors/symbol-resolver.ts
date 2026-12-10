import ts from 'typescript';
import { findDeclaredSymbol, type DeclaredSymbol } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';

export type Resolution =
  | { status: 'found'; symbol: DeclaredSymbol }
  | { status: 'missing'; detail: string }
  | { status: 'outside' };

export function resolveReference(node: ts.Node, context: SourceContext): Resolution {
  const symbol = findReferencedSymbol(node, context.checker);

  if (symbol === undefined) {
    return { status: 'outside' };
  }

  if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) {
    return resolveAlias(symbol, context);
  }

  return resolveDeclarations(symbol.declarations ?? [], context);
}

export function resolveSignature(call: ts.CallLikeExpression, context: SourceContext): Resolution {
  const declaration = context.checker.getResolvedSignature(call)?.declaration;

  return declaration === undefined || ts.isJSDocSignature(declaration) ? { status: 'outside' } : resolveDeclarations([declaration], context);
}

export function resolveDefaultExport(moduleSpecifier: ts.Expression, context: SourceContext): Resolution {
  return resolveModuleExport(moduleSpecifier, 'default', context);
}

export function resolveModuleExport(moduleSpecifier: ts.Expression, exportName: string, context: SourceContext): Resolution {
  const moduleSymbol = context.checker.getSymbolAtLocation(moduleSpecifier);
  const specifierText = ts.isStringLiteralLike(moduleSpecifier) ? moduleSpecifier.text : '';

  if (moduleSymbol === undefined) {
    return specifierText.startsWith('.') ? { status: 'missing', detail: `${exportName} from '${specifierText}'` } : { status: 'outside' };
  }

  const exported = context.checker.tryGetMemberInModuleExports(exportName, moduleSymbol);

  if (exported === undefined) {
    return { status: 'outside' };
  }

  const isAlias = (exported.flags & ts.SymbolFlags.Alias) !== 0;

  return isAlias ? resolveAlias(exported, context) : resolveDeclarations(exported.declarations ?? [], context);
}

export function resolveDeclarations(declarations: readonly ts.Node[], context: SourceContext): Resolution {
  for (const declaration of declarations) {
    const sourceFile = declaration.getSourceFile();

    if (!context.isAnalyzedFile(sourceFile)) {
      continue;
    }

    const declared = findDeclaredSymbol(declaration, context.toRelativePath(sourceFile));

    if (declared !== undefined) {
      return { status: 'found', symbol: declared };
    }
  }

  return { status: 'outside' };
}

function findReferencedSymbol(node: ts.Node, checker: ts.TypeChecker): ts.Symbol | undefined {
  if (ts.isShorthandPropertyAssignment(node)) {
    return checker.getShorthandAssignmentValueSymbol(node);
  }

  return checker.getSymbolAtLocation(node);
}

function resolveAlias(alias: ts.Symbol, context: SourceContext): Resolution {
  const target = context.checker.getAliasedSymbol(alias);
  const targetDeclarations = target.declarations ?? [];

  if (targetDeclarations.length > 0) {
    return resolveDeclarations(targetDeclarations, context);
  }

  const moduleSpecifier = findImportedModule(alias);
  const isLocalModule = moduleSpecifier !== undefined && moduleSpecifier.startsWith('.');

  return isLocalModule ? { status: 'missing', detail: `${alias.name} from '${moduleSpecifier}'` } : { status: 'outside' };
}

function findImportedModule(alias: ts.Symbol): string | undefined {
  let current: ts.Node | undefined = alias.declarations?.[0];

  while (current !== undefined && !ts.isImportDeclaration(current)) {
    current = current.parent;
  }

  return current !== undefined && ts.isStringLiteral(current.moduleSpecifier) ? current.moduleSpecifier.text : undefined;
}
