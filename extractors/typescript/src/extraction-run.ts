import path from 'node:path';
import type ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { listDeclaredSymbols, listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { GraphBuffer } from './graph-buffer.ts';
import { collectImplementations } from './interface-members.ts';
import { createProjectProgram, type ProjectProgram } from './program-factory.ts';
import { findProjectCandidates, type ProjectCandidate } from './project-discovery.ts';
import { collectReferences } from './reference-collector.ts';
import { collectRequests } from './request-collector.ts';
import { collectRequestForwarders } from './request-forwarders.ts';
import { collectRoutes } from './route-collector.ts';
import { resolveRouteMounts } from './route-mounts.ts';
import { collectSdkCalls } from './sdk-calls.ts';
import type { EdgeEntry, ExtractorRequest, ProjectEntry, SnapshotDocument } from './snapshot-model.ts';
import { SourceContext, type SharedState } from './source-context.ts';
import { describeSymbolDoc } from './symbol-docs.ts';

export const EXTRACTOR_IDENTITY = { id: 'typescript-compiler', version: '0.1.0' };

export function extractSnapshot(request: ExtractorRequest): SnapshotDocument {
  const repositoryRoot = path.resolve(request.repository_root);
  const buffer = new GraphBuffer();
  const shared: SharedState = { buffer, analyzedFiles: new Set<string>(), httpForwarders: new Map(), graphqlForwarders: new Map(), routeMounts: [], forwarderNames: new Set(), interfaceCalls: [] };
  const pendingCandidates = findProjectCandidates(repositoryRoot);
  const visitedConfigs = new Set<string>();
  const projects: ProjectEntry[] = [];

  while (pendingCandidates.length > 0) {
    const candidate = pendingCandidates.shift() as ProjectCandidate;
    const candidateKey = path.resolve(candidate.path);

    if (visitedConfigs.has(candidateKey)) {
      continue;
    }

    visitedConfigs.add(candidateKey);
    projects.push(analyzeProject(candidate, repositoryRoot, shared, pendingCandidates));
  }

  resolveRouteMounts(shared.routeMounts, buffer);
  linkInterfaceCalls(shared.interfaceCalls, buffer);

  return {
    schema_version: 1,
    revision: request.revision,
    extractor: EXTRACTOR_IDENTITY,
    projects,
    symbols: buffer.listSymbols(),
    edges: buffer.listEdges(),
    db_access: [],
    unresolved: buffer.listUnresolved(),
    outbound_requests: buffer.listRequests(),
    external_calls: buffer.listExternalCalls(),
  };
}

function analyzeProject(candidate: ProjectCandidate, repositoryRoot: string, shared: SharedState, pendingCandidates: ProjectCandidate[]): ProjectEntry {
  const projectPath = toRelativePath(repositoryRoot, candidate.kind === 'inferred' ? path.join(candidate.path, 'package.json') : candidate.path);
  let projectProgram: ProjectProgram;

  try {
    projectProgram = createProjectProgram(candidate);
  } catch (error) {
    return { path: projectPath, status: 'skipped', reason: error instanceof Error ? error.message : String(error) };
  }

  const context = new SourceContext(projectProgram.program.getTypeChecker(), repositoryRoot, shared);
  const sourceFiles = projectProgram.program.getSourceFiles().filter((sourceFile) => context.isAnalyzedFile(sourceFile) && !shared.analyzedFiles.has(sourceFile.fileName));
  const declaredByFile = sourceFiles.map((sourceFile) => ({ sourceFile, declaredSymbols: listDeclaredSymbols(sourceFile, context.toRelativePath(sourceFile)) }));

  collectRequestForwarders(declaredByFile.flatMap((entry) => entry.declaredSymbols), context);

  for (const { sourceFile, declaredSymbols } of declaredByFile) {
    shared.analyzedFiles.add(sourceFile.fileName);
    analyzeSourceFile(sourceFile, declaredSymbols, context);
  }

  pendingCandidates.push(...projectProgram.referencedConfigPaths.map((configPath): ProjectCandidate => ({ kind: 'config', path: configPath })));

  return { path: projectPath, status: 'analyzed' };
}

function analyzeSourceFile(sourceFile: ts.SourceFile, declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  for (const declared of declaredSymbols) {
    const doc = describeSymbolDoc(declared, context.checker);

    context.buffer.addSymbol({
      id: declared.id,
      kind: declared.kind,
      name: declared.name,
      location: context.locate(declared.node),
      body_hash: computeBodyHash([declared.node]),
      ...(doc === undefined ? {} : { doc }),
    });
    collectReferences(declared.id, declared.body, context);
    collectRequests(declared.id, declared.body, context, isForwarder(declared.id, context) ? listParameters(declared.node) : []);
    collectSdkCalls(declared.id, declared.body, context);
  }

  collectRoutes(sourceFile, context);
  collectImplementations(sourceFile, context);
}

function linkInterfaceCalls(interfaceCalls: readonly EdgeEntry[], buffer: GraphBuffer): void {
  const implementedIds = new Set(buffer.listEdges().filter((edge) => edge.kind === 'implements').map((edge) => edge.from));

  for (const call of interfaceCalls.filter((candidate) => implementedIds.has(candidate.to))) {
    buffer.addEdge(call);
  }
}

function isForwarder(id: string, context: SourceContext): boolean {
  return context.httpForwarders.has(id) || context.graphqlForwarders.has(id);
}

function toRelativePath(repositoryRoot: string, filePath: string): string {
  return path.relative(repositoryRoot, filePath).split(path.sep).join('/');
}
