import path from 'node:path';
import ts from 'typescript';
import type { TestCaseEntry } from '../snapshot/snapshot-model.ts';
import type { SourceContext } from './source-context.ts';

type TestVerdict = Pick<TestCaseEntry, 'level' | 'proof'>;

const BROWSER_PACKAGES = /^(?:@playwright\/test|playwright|playwright-core|cypress|puppeteer|puppeteer-core|selenium-webdriver|webdriverio|@wdio\/.+|testcafe|nightwatch)$/;
const CONNECTION_PACKAGES = /^(?:supertest|testcontainers|@testcontainers\/.+|pg|postgres|mysql|mysql2|mysql2\/promise|mongodb|mongoose|redis|ioredis|better-sqlite3|amqplib|kafkajs)$/;
const RENDER_PACKAGES = /^(?:@testing-library\/(?:react|vue|svelte|angular|preact|react-native)|@vue\/test-utils|enzyme|react-test-renderer|vitest-browser-.+)(?:\/.+)?$/;
const FAKE_BACKEND_PACKAGES = /^(?:msw|nock|fetch-mock|fetch-mock-jest|vitest-fetch-mock|jest-fetch-mock|axios-mock-adapter|miragejs)(?:\/.+)?$/;
const FAKE_FETCH_PATTERN = /stubGlobal\(\s*['"]fetch['"]|(?:globalThis|global|window)\.fetch\s*=|spyOn\(\s*(?:globalThis|global|window)\s*,\s*['"]fetch['"]/;
const CYPRESS_PATTERN = /\bcy\.\w+\(/;

interface ImportHit {
  steps: string[];
  target: string;
}

interface ModuleImport {
  specifier: string;
  sourceFile: ts.SourceFile | undefined;
}

export function findTestLevel(sourceFile: ts.SourceFile, context: SourceContext): TestVerdict {
  const visited = listReachedFiles(sourceFile, context);
  const browser = CYPRESS_PATTERN.test(sourceFile.text) ? { steps: [describeFile(sourceFile)], target: 'cypress' } : findPackage(visited, BROWSER_PACKAGES, context);

  if (browser !== undefined) {
    return { level: 'e2e', proof: browser };
  }

  const connection = findPackage(visited, CONNECTION_PACKAGES, context);

  if (connection !== undefined) {
    return { level: 'integration', proof: connection };
  }

  const isRendered = findPackage(visited, RENDER_PACKAGES, context) !== undefined;
  const fakeBackend = isRendered ? (findPackage(visited, FAKE_BACKEND_PACKAGES, context) ?? findFakeFetch(visited)) : undefined;

  return fakeBackend === undefined ? { level: 'unit' } : { level: 'integration', proof: fakeBackend };
}

function listReachedFiles(start: ts.SourceFile, context: SourceContext): Map<ts.SourceFile, string[]> {
  const mocked = listMockedModules(start);
  const stepsByFile = new Map<ts.SourceFile, string[]>([[start, [describeFile(start)]]]);

  for (const [sourceFile, steps] of stepsByFile) {
    const importedFiles = listImports(sourceFile, context).filter((entry) => sourceFile !== start || !mocked.has(entry.specifier)).map((entry) => entry.sourceFile);

    for (const importedFile of importedFiles) {
      if (importedFile !== undefined && context.isAnalyzedFile(importedFile) && !stepsByFile.has(importedFile)) {
        stepsByFile.set(importedFile, [...steps, describeFile(importedFile)]);
      }
    }
  }

  return stepsByFile;
}

function findPackage(stepsByFile: ReadonlyMap<ts.SourceFile, string[]>, packages: RegExp, context: SourceContext): ImportHit | undefined {
  for (const [sourceFile, steps] of stepsByFile) {
    const found = listImports(sourceFile, context).find((entry) => packages.test(entry.specifier));

    if (found !== undefined) {
      return { steps, target: found.specifier };
    }
  }

  return undefined;
}

function findFakeFetch(stepsByFile: ReadonlyMap<ts.SourceFile, string[]>): ImportHit | undefined {
  const found = [...stepsByFile].find(([sourceFile]) => FAKE_FETCH_PATTERN.test(sourceFile.text));

  return found === undefined ? undefined : { steps: found[1], target: 'fetch' };
}

function listImports(sourceFile: ts.SourceFile, context: SourceContext): ModuleImport[] {
  const known = context.importsByFile.get(sourceFile);

  if (known !== undefined) {
    return known;
  }

  const imports = sourceFile.statements.flatMap((statement) => {
    const specifier = findRuntimeSpecifier(statement);

    return specifier === undefined ? [] : [{ specifier: specifier.text, sourceFile: context.checker.getSymbolAtLocation(specifier)?.declarations?.find(ts.isSourceFile) }];
  });

  context.importsByFile.set(sourceFile, imports);

  return imports;
}

function findRuntimeSpecifier(statement: ts.Statement): ts.StringLiteral | undefined {
  const isImport = ts.isImportDeclaration(statement) && statement.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword;
  const isReexport = ts.isExportDeclaration(statement) && !statement.isTypeOnly;
  const specifier = isImport || isReexport ? statement.moduleSpecifier : undefined;

  return specifier !== undefined && ts.isStringLiteral(specifier) ? specifier : undefined;
}

function listMockedModules(sourceFile: ts.SourceFile): Set<string> {
  return new Set([...sourceFile.text.matchAll(/\b(?:vi|jest)\.mock\(\s*(?:import\(\s*)?['"]([^'"]+)['"]/g)].map((match) => match[1] ?? ''));
}

function describeFile(sourceFile: ts.SourceFile): string {
  return path.basename(sourceFile.fileName);
}
