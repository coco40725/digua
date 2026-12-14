import path from 'node:path';
import { SourceWalker } from './collectors/source-walker.ts';
import { CompilerProjectReader, type ProjectReader } from './reader/project-reader.ts';
import { SnapshotBuilder } from './snapshot/snapshot-builder.ts';
import type { ExtractorRequest, SnapshotDocument } from './snapshot/snapshot-model.ts';

export const EXTRACTOR_IDENTITY = { id: 'typescript-compiler', version: '0.1.0' };

export function extractSnapshot(request: ExtractorRequest): SnapshotDocument {
  const repositoryRoot = path.resolve(request.repository_root);
  const reader: ProjectReader = new CompilerProjectReader();
  const builder = new SnapshotBuilder();
  const walker = new SourceWalker(repositoryRoot, builder);

  for (const project of reader.read(repositoryRoot)) {
    if (project.kind === 'skipped') {
      builder.addProject({ path: project.path, status: 'skipped', reason: project.reason });
      continue;
    }

    walker.walkProgram(project.program, project.path);
    builder.addProject({ path: project.path, status: 'analyzed' });
  }

  walker.finish();

  return builder.build(request.revision, EXTRACTOR_IDENTITY);
}
