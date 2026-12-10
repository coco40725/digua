import path from 'node:path';
import type ts from 'typescript';
import { createProjectProgram, type ProjectProgram } from './program-factory.ts';
import { findProjectCandidates, type ProjectCandidate } from './project-discovery.ts';

export type ReadProject = { kind: 'loaded'; path: string; program: ts.Program } | { kind: 'skipped'; path: string; reason: string };

export interface ProjectReader {
  read(repositoryRoot: string): Iterable<ReadProject>;
}

export class CompilerProjectReader implements ProjectReader {
  *read(repositoryRoot: string): Generator<ReadProject> {
    const pendingCandidates = findProjectCandidates(repositoryRoot);
    const visitedConfigs = new Set<string>();

    while (pendingCandidates.length > 0) {
      const candidate = pendingCandidates.shift() as ProjectCandidate;
      const candidateKey = path.resolve(candidate.path);

      if (visitedConfigs.has(candidateKey)) {
        continue;
      }

      visitedConfigs.add(candidateKey);
      yield readProject(candidate, repositoryRoot, pendingCandidates);
    }
  }
}

function readProject(candidate: ProjectCandidate, repositoryRoot: string, pendingCandidates: ProjectCandidate[]): ReadProject {
  const projectPath = toRelativePath(repositoryRoot, candidate.kind === 'inferred' ? path.join(candidate.path, 'package.json') : candidate.path);
  let projectProgram: ProjectProgram;

  try {
    projectProgram = createProjectProgram(candidate);
  } catch (error) {
    return { kind: 'skipped', path: projectPath, reason: error instanceof Error ? error.message : String(error) };
  }

  pendingCandidates.push(...projectProgram.referencedConfigPaths.map((configPath): ProjectCandidate => ({ kind: 'config', path: configPath })));

  return { kind: 'loaded', path: projectPath, program: projectProgram.program };
}

function toRelativePath(repositoryRoot: string, filePath: string): string {
  return path.relative(repositoryRoot, filePath).split(path.sep).join('/');
}
