import path from 'node:path';
import ts from 'typescript';
import type { BoundaryCheckEntry } from '../snapshot/snapshot-model.ts';
import type { BoundaryMatcher, BoundaryRule } from './boundary-config.ts';
import type { SourceContext } from './source-context.ts';

export interface FileImport {
  from: ts.SourceFile;
  to: ts.SourceFile;
}

const GROUP_REFERENCE = /\$(\d)/g;
const compiledPatterns = new Map<string, RegExp>();

function compilePattern(pattern: string): RegExp {
  const known = compiledPatterns.get(pattern);

  if (known !== undefined) {
    return known;
  }

  const compiled = new RegExp(pattern);

  compiledPatterns.set(pattern, compiled);

  return compiled;
}

export function listFileImports(sourceFiles: readonly ts.SourceFile[], context: SourceContext): FileImport[] {
  return sourceFiles.flatMap((sourceFile) => {
    const targets = listModuleSpecifiers(sourceFile)
      .map((specifier) => findImportedFile(specifier, context))
      .filter((target): target is ts.SourceFile => target !== undefined && target !== sourceFile && context.isAnalyzedFile(target));

    return [...new Set(targets)].map((target) => ({ from: sourceFile, to: target }));
  });
}

export function checkRule(rule: BoundaryRule, fileImports: readonly FileImport[], configFolder: string, context: SourceContext): BoundaryCheckEntry[] {
  return fileImports.flatMap((fileImport) => {
    const fromPath = toConfigPath(fileImport.from, configFolder);
    const toPath = toConfigPath(fileImport.to, configFolder);
    const groups = fromPath === undefined || toPath === undefined ? undefined : matchFrom(rule.from, fromPath);

    if (groups === undefined || toPath === undefined || !matchesAny(rule.to.paths, toPath, groups, true)) {
      return [];
    }

    const isViolation = !matchesAny(rule.to.pathNots, toPath, groups, false);
    const check = { from: context.toRelativePath(fileImport.from), to: context.toRelativePath(fileImport.to) };

    return [isViolation ? { ...check, violation: true as const } : check];
  });
}

function listModuleSpecifiers(sourceFile: ts.SourceFile): ts.StringLiteralLike[] {
  const specifiers: ts.StringLiteralLike[] = [];
  const visit = (node: ts.Node): void => {
    const specifier = findSpecifier(node);

    if (specifier !== undefined) {
      specifiers.push(specifier);
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

  return specifiers;
}

function findSpecifier(node: ts.Node): ts.StringLiteralLike | undefined {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier !== undefined && ts.isStringLiteralLike(node.moduleSpecifier)) {
    return node.moduleSpecifier;
  }

  if (ts.isCallExpression(node) && isModuleCall(node) && node.arguments[0] !== undefined && ts.isStringLiteralLike(node.arguments[0])) {
    return node.arguments[0];
  }

  return undefined;
}

function isModuleCall(call: ts.CallExpression): boolean {
  return call.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(call.expression) && call.expression.text === 'require');
}

function findImportedFile(specifier: ts.StringLiteralLike, context: SourceContext): ts.SourceFile | undefined {
  const moduleSymbol = context.checker.getSymbolAtLocation(specifier);

  return moduleSymbol?.declarations?.find((declaration): declaration is ts.SourceFile => ts.isSourceFile(declaration));
}

function toConfigPath(sourceFile: ts.SourceFile, configFolder: string): string | undefined {
  const relativePath = path.relative(configFolder, sourceFile.fileName);

  return relativePath.startsWith('..') || path.isAbsolute(relativePath) ? undefined : relativePath.split(path.sep).join('/');
}

function matchFrom(matcher: BoundaryMatcher, filePath: string): RegExpExecArray | [] | undefined {
  if (matchesAny(matcher.pathNots, filePath, [], false)) {
    return undefined;
  }

  if (matcher.paths === undefined) {
    return [];
  }

  return matcher.paths.map((pattern) => compilePattern(pattern).exec(filePath)).find((match) => match !== null) ?? undefined;
}

function matchesAny(patterns: readonly string[] | undefined, filePath: string, groups: readonly (string | undefined)[], isEmptyMatch: boolean): boolean {
  if (patterns === undefined || patterns.length === 0) {
    return isEmptyMatch;
  }

  return patterns.some((pattern) => compilePattern(pattern.replace(GROUP_REFERENCE, (_, index: string) => groups[Number(index)] ?? '')).test(filePath));
}
