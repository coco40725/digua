import path from 'node:path';
import type ts from 'typescript';
import type { SnapshotBuilder } from '../snapshot/snapshot-builder.ts';
import type { BoundaryConfigEntry, EdgeEntry } from '../snapshot/snapshot-model.ts';
import { checkRule, listFileImports } from './boundary-checks.ts';
import { findBoundaryConfigPath, readBoundaryConfig, type BoundaryConfigRead } from './boundary-config.ts';
import { computeBodyHash } from './body-hasher.ts';
import { collectChannelForwarders } from './channel-forwarders.ts';
import { collectChannelTouches } from './channel-touches.ts';
import type { Collector } from './collector.ts';
import { listDeclaredSymbols, listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { collectImplementations } from './interface-members.ts';
import { collectReferences } from './reference-collector.ts';
import { collectRequests } from './request-collector.ts';
import { collectRequestForwarders } from './request-forwarders.ts';
import { collectRoutes } from './route-collector.ts';
import { resolveRouteMounts } from './route-mounts.ts';
import { collectSdkCalls } from './sdk-calls.ts';
import { SourceContext, type SharedState } from './source-context.ts';
import { describeSymbolDoc } from './symbol-docs.ts';
import { collectTestCases } from './test-cases.ts';

const SYMBOL_COLLECTORS: readonly Collector<DeclaredSymbol>[] = [
  { collect: (declared, context) => collectReferences(declared.id, declared.body, context) },
  { collect: (declared, context) => collectRequests(declared.id, declared.body, context, isForwarder(declared.id, context) ? listParameters(declared.node) : []) },
  { collect: (declared, context) => collectSdkCalls(declared.id, declared.body, context) },
  { collect: collectChannelTouches },
];

const FILE_COLLECTORS: readonly Collector<ts.SourceFile>[] = [{ collect: collectRoutes }, { collect: collectImplementations }];

const TEST_FILE_SYMBOL = '(file)';

interface FileDeclarations {
  sourceFile: ts.SourceFile;
  declaredSymbols: DeclaredSymbol[];
  isTest: boolean;
}

export class SourceWalker {
  readonly #repositoryRoot: string;
  readonly #shared: SharedState;

  constructor(repositoryRoot: string, builder: SnapshotBuilder) {
    this.#repositoryRoot = repositoryRoot;
    this.#shared = { builder, analyzedFiles: new Set<string>(), boundaryConfigs: new Map(), httpForwarders: new Map(), graphqlForwarders: new Map(), routeMounts: [], forwarderNames: new Set(), interfaceCalls: [], channelForwarders: new Map() };
  }

  walkProgram(program: ts.Program, projectPath: string): void {
    const context = new SourceContext(program.getTypeChecker(), this.#repositoryRoot, this.#shared);
    const sourceFiles = program.getSourceFiles().filter((sourceFile) => context.isAnalyzedFile(sourceFile) && !this.#shared.analyzedFiles.has(sourceFile.fileName));
    const declaredByFile: FileDeclarations[] = sourceFiles.map((sourceFile) => ({ sourceFile, declaredSymbols: listDeclaredSymbols(sourceFile, context.toRelativePath(sourceFile)), isTest: context.isTestFile(sourceFile) }));

    const productionSymbols = declaredByFile.filter((entry) => !entry.isTest).flatMap((entry) => entry.declaredSymbols);

    collectRequestForwarders(productionSymbols, context);
    collectChannelForwarders(productionSymbols, context);

    for (const { sourceFile, declaredSymbols, isTest } of declaredByFile) {
      this.#shared.analyzedFiles.add(sourceFile.fileName);

      if (isTest) {
        walkTestFile(sourceFile, declaredSymbols, context);
      } else {
        walkSourceFile(sourceFile, declaredSymbols, context);
      }
    }

    const productionFiles = declaredByFile.filter((entry) => !entry.isTest).map((entry) => entry.sourceFile);

    collectBoundaryChecks(productionFiles, path.join(this.#repositoryRoot, path.dirname(projectPath)), context);
  }

  finish(): void {
    resolveRouteMounts(this.#shared.routeMounts, this.#shared.builder);
    linkInterfaceCalls(this.#shared.interfaceCalls, this.#shared.builder);
  }
}

function collectBoundaryChecks(productionFiles: readonly ts.SourceFile[], projectFolder: string, context: SourceContext): void {
  const configPath = findBoundaryConfigPath(projectFolder, context.repositoryRoot);

  if (configPath === undefined || productionFiles.length === 0) {
    return;
  }

  const config = readSharedBoundaryConfig(configPath, context);

  if (config.status !== 'read') {
    return;
  }

  const fileImports = listFileImports(productionFiles, context);
  const configKey = toRepositoryPath(configPath, context);

  for (const rule of config.rules) {
    context.builder.addBoundaryChecks(configKey, rule.name, checkRule(rule, fileImports, path.dirname(configPath), context));
  }
}

function readSharedBoundaryConfig(configPath: string, context: SourceContext): BoundaryConfigRead {
  const configKey = toRepositoryPath(configPath, context);
  const known = context.boundaryConfigs.get(configPath);

  if (known !== undefined) {
    return known;
  }

  const config = readBoundaryConfig(configPath);

  context.boundaryConfigs.set(configPath, config);

  if (!context.builder.hasBoundaryConfig(configKey)) {
    context.builder.addBoundaryConfig(toConfigEntry(config, configKey));
  }

  return config;
}

function toConfigEntry(config: BoundaryConfigRead, configKey: string): BoundaryConfigEntry {
  if (config.status === 'unreadable') {
    return { tool: 'dependency-cruiser', path: configKey, status: 'unreadable', reason: config.reason, rules: [] };
  }

  const rules = config.rules.map((rule) => ({ name: rule.name, ...(rule.comment === undefined ? {} : { comment: rule.comment }), checks: [] }));
  const skipped = config.skippedRules.length === 0 ? {} : { skipped_rules: config.skippedRules };

  return { tool: 'dependency-cruiser', path: configKey, status: 'read', rules, ...skipped };
}

function toRepositoryPath(filePath: string, context: SourceContext): string {
  return path.relative(context.repositoryRoot, filePath).split(path.sep).join('/');
}

function addDeclaredSymbol(declared: DeclaredSymbol, context: SourceContext): void {
  const doc = describeSymbolDoc(declared, context.checker);

  context.builder.addSymbol({
    id: declared.id,
    kind: declared.kind,
    name: declared.name,
    location: context.locate(declared.node),
    body_hash: computeBodyHash([declared.node]),
    ...(doc === undefined ? {} : { doc }),
  });
}

function walkSourceFile(sourceFile: ts.SourceFile, declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  for (const declared of declaredSymbols) {
    addDeclaredSymbol(declared, context);
    SYMBOL_COLLECTORS.forEach((collector) => collector.collect(declared, context));
  }

  FILE_COLLECTORS.forEach((collector) => collector.collect(sourceFile, context));
}

function walkTestFile(sourceFile: ts.SourceFile, declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  const fileId = `ts:${context.toRelativePath(sourceFile)}:${TEST_FILE_SYMBOL}`;

  for (const declared of declaredSymbols) {
    addDeclaredSymbol(declared, context);
    collectReferences(declared.id, declared.body, context);
  }

  context.builder.addSymbol({ id: fileId, kind: 'function', name: TEST_FILE_SYMBOL, location: context.locate(sourceFile), body_hash: computeBodyHash([sourceFile]) });
  collectReferences(fileId, sourceFile, context);
  collectTestCases(sourceFile, context);
}

function linkInterfaceCalls(interfaceCalls: readonly EdgeEntry[], builder: SnapshotBuilder): void {
  const implementedIds = new Set(builder.listEdges().filter((edge) => edge.kind === 'implements').map((edge) => edge.from));

  for (const call of interfaceCalls.filter((candidate) => implementedIds.has(candidate.to))) {
    builder.addEdge(call);
  }
}

function isForwarder(id: string, context: SourceContext): boolean {
  return context.httpForwarders.has(id) || context.graphqlForwarders.has(id);
}
