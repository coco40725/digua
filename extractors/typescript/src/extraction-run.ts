import path from 'node:path';
import type ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { listDeclaredSymbols } from './declared-symbol.ts';
import { GraphBuffer } from './graph-buffer.ts';
import { createProjectProgram, type ProjectProgram } from './program-factory.ts';
import { findProjectCandidates, type ProjectCandidate } from './project-discovery.ts';
import { collectReferences } from './reference-collector.ts';
import { collectRequests } from './request-collector.ts';
import { collectRoutes } from './route-collector.ts';
import type { ExtractorRequest, ProjectEntry, SnapshotDocument } from './snapshot-model.ts';
import { SourceContext } from './source-context.ts';

export const EXTRACTOR_IDENTITY = { id: 'typescript-compiler', version: '0.1.0' };

export function extractSnapshot(request: ExtractorRequest): SnapshotDocument {
  const repositoryRoot = path.resolve(request.repository_root);
  const buffer = new GraphBuffer();
  const analyzedFiles = new Set<string>();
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
    projects.push(analyzeProject(candidate, repositoryRoot, buffer, analyzedFiles, pendingCandidates));
  }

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

function analyzeProject(candidate: ProjectCandidate, repositoryRoot: string, buffer: GraphBuffer, analyzedFiles: Set<string>, pendingCandidates: ProjectCandidate[]): ProjectEntry {
  const projectPath = toRelativePath(repositoryRoot, candidate.kind === 'inferred' ? path.join(candidate.path, 'package.json') : candidate.path);
  let projectProgram: ProjectProgram;

  try {
    projectProgram = createProjectProgram(candidate);
  } catch (error) {
    return { path: projectPath, status: 'skipped', reason: error instanceof Error ? error.message : String(error) };
  }

  const context = new SourceContext(projectProgram.program.getTypeChecker(), repositoryRoot, buffer);
  const sourceFiles = projectProgram.program.getSourceFiles().filter((sourceFile) => context.isAnalyzedFile(sourceFile) && !analyzedFiles.has(sourceFile.fileName));

  for (const sourceFile of sourceFiles) {
    analyzedFiles.add(sourceFile.fileName);
    analyzeSourceFile(sourceFile, context);
  }

  pendingCandidates.push(...projectProgram.referencedConfigPaths.map((configPath): ProjectCandidate => ({ kind: 'config', path: configPath })));

  return { path: projectPath, status: 'analyzed' };
}

function analyzeSourceFile(sourceFile: ts.SourceFile, context: SourceContext): void {
  const declaredSymbols = listDeclaredSymbols(sourceFile, context.toRelativePath(sourceFile));

  for (const declared of declaredSymbols) {
    context.buffer.addSymbol({
      id: declared.id,
      kind: declared.kind,
      name: declared.name,
      location: context.locate(declared.node),
      body_hash: computeBodyHash([declared.node]),
    });
    collectReferences(declared.id, declared.body, context);
    collectRequests(declared.id, declared.body, context);
  }

  collectRoutes(sourceFile, context);
}

function toRelativePath(repositoryRoot: string, filePath: string): string {
  return path.relative(repositoryRoot, filePath).split(path.sep).join('/');
}
