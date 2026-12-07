import path from 'node:path';
import type ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { listDeclaredSymbols, listParameters, type DeclaredSymbol } from './declared-symbol.ts';
import { GraphBuffer } from './graph-buffer.ts';
import { collectHttpForwarders } from './http-forwarders.ts';
import type { HttpTemplate } from './http-requests.ts';
import { createProjectProgram, type ProjectProgram } from './program-factory.ts';
import { findProjectCandidates, type ProjectCandidate } from './project-discovery.ts';
import { collectReferences } from './reference-collector.ts';
import { collectRequests } from './request-collector.ts';
import { collectRoutes } from './route-collector.ts';
import { resolveRouteMounts, type RouteMount } from './route-mounts.ts';
import type { ExtractorRequest, ProjectEntry, SnapshotDocument } from './snapshot-model.ts';
import { SourceContext } from './source-context.ts';

export const EXTRACTOR_IDENTITY = { id: 'typescript-compiler', version: '0.1.0' };

export function extractSnapshot(request: ExtractorRequest): SnapshotDocument {
  const repositoryRoot = path.resolve(request.repository_root);
  const buffer = new GraphBuffer();
  const shared: SharedState = { buffer, analyzedFiles: new Set<string>(), httpForwarders: new Map(), routeMounts: [] };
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
  };
}

interface SharedState {
  buffer: GraphBuffer;
  analyzedFiles: Set<string>;
  httpForwarders: Map<string, HttpTemplate>;
  routeMounts: RouteMount[];
}

function analyzeProject(candidate: ProjectCandidate, repositoryRoot: string, shared: SharedState, pendingCandidates: ProjectCandidate[]): ProjectEntry {
  const projectPath = toRelativePath(repositoryRoot, candidate.kind === 'inferred' ? path.join(candidate.path, 'package.json') : candidate.path);
  let projectProgram: ProjectProgram;

  try {
    projectProgram = createProjectProgram(candidate);
  } catch (error) {
    return { path: projectPath, status: 'skipped', reason: error instanceof Error ? error.message : String(error) };
  }

  const context = new SourceContext(projectProgram.program.getTypeChecker(), repositoryRoot, shared.buffer, shared.httpForwarders, shared.routeMounts);
  const sourceFiles = projectProgram.program.getSourceFiles().filter((sourceFile) => context.isAnalyzedFile(sourceFile) && !shared.analyzedFiles.has(sourceFile.fileName));
  const declaredByFile = sourceFiles.map((sourceFile) => ({ sourceFile, declaredSymbols: listDeclaredSymbols(sourceFile, context.toRelativePath(sourceFile)) }));

  collectHttpForwarders(declaredByFile.flatMap((entry) => entry.declaredSymbols), context);

  for (const { sourceFile, declaredSymbols } of declaredByFile) {
    shared.analyzedFiles.add(sourceFile.fileName);
    analyzeSourceFile(sourceFile, declaredSymbols, context);
  }

  pendingCandidates.push(...projectProgram.referencedConfigPaths.map((configPath): ProjectCandidate => ({ kind: 'config', path: configPath })));

  return { path: projectPath, status: 'analyzed' };
}

function analyzeSourceFile(sourceFile: ts.SourceFile, declaredSymbols: readonly DeclaredSymbol[], context: SourceContext): void {
  for (const declared of declaredSymbols) {
    context.buffer.addSymbol({
      id: declared.id,
      kind: declared.kind,
      name: declared.name,
      location: context.locate(declared.node),
      body_hash: computeBodyHash([declared.node]),
    });
    collectReferences(declared.id, declared.body, context);
    collectRequests(declared.id, declared.body, context, context.httpForwarders.has(declared.id) ? listParameters(declared.node) : []);
  }

  collectRoutes(sourceFile, context);
}

function toRelativePath(repositoryRoot: string, filePath: string): string {
  return path.relative(repositoryRoot, filePath).split(path.sep).join('/');
}
