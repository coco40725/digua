import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractSnapshot } from '../src/extraction-run.ts';
import type { SnapshotDocument } from '../src/snapshot/snapshot-model.ts';

export function extractInlineProject(files: Readonly<Record<string, string>>): SnapshotDocument {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'digua-ts-'));

  try {
    fs.writeFileSync(path.join(root, 'package.json'), '{ "name": "inline-app", "private": true }');

    for (const [relativePath, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
      fs.writeFileSync(path.join(root, relativePath), content);
    }

    return extractSnapshot({ protocol_version: 1, repository_root: root, revision: 'inline' });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
