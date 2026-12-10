import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSnapshot } from '../src/extraction-run.ts';
import type { EdgeEntry, SnapshotDocument, SymbolEntry } from '../src/snapshot/snapshot-model.ts';

export const FIXTURE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../fixtures/typescript');

let cachedSnapshot: SnapshotDocument | undefined;

export function loadFixtureSnapshot(): SnapshotDocument {
  cachedSnapshot ??= extractSnapshot({ protocol_version: 1, repository_root: FIXTURE_ROOT, revision: 'fixture' });

  return cachedSnapshot;
}

export function findSymbol(id: string): SymbolEntry | undefined {
  return loadFixtureSnapshot().symbols.find((symbol) => symbol.id === id);
}

export function findEdge(from: string, to: string): EdgeEntry | undefined {
  return loadFixtureSnapshot().edges.find((edge) => edge.from === from && edge.to === to);
}
