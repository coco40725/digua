import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

type Layer = 'reader' | 'collectors' | 'snapshot';

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const LAYERS: readonly Layer[] = ['reader', 'collectors', 'snapshot'];
const TOP_FILES = ['extraction-run.ts', 'main.ts'];
const ALLOWED_IMPORTS: Record<Layer, readonly Layer[]> = { reader: ['reader'], collectors: ['reader', 'collectors', 'snapshot'], snapshot: ['snapshot'] };
const IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"](\.{1,2}\/[^'"]+)['"]/gm;

function listFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? listFiles(path.join(directory, entry.name)) : [path.join(directory, entry.name)]));
}

function findLayer(filePath: string): Layer | 'top' | undefined {
  const [folder] = path.relative(SOURCE_ROOT, filePath).split(path.sep);

  if (TOP_FILES.includes(folder ?? '')) {
    return 'top';
  }

  return LAYERS.find((layer) => layer === folder);
}

function listImportedFiles(filePath: string): string[] {
  const text = fs.readFileSync(filePath, 'utf8');

  return [...text.matchAll(IMPORT_PATTERN)].map((match) => path.resolve(path.dirname(filePath), match[1] ?? ''));
}

describe('不是規則：結構防線', () => {
  test('every source file sits in a layer folder or is one of the top-level entry files', () => {
    const stray = listFiles(SOURCE_ROOT).filter((filePath) => findLayer(filePath) === undefined);

    assert.deepEqual(stray, []);
  });

  test('reader and snapshot do not import a layer that depends on them, and no layer imports the top-level files', () => {
    const violations = LAYERS.flatMap((layer) =>
      listFiles(path.join(SOURCE_ROOT, layer)).flatMap((filePath) =>
        listImportedFiles(filePath)
          .filter((imported) => {
            const importedLayer = findLayer(imported);

            return importedLayer === 'top' || (importedLayer !== undefined && !ALLOWED_IMPORTS[layer].includes(importedLayer));
          })
          .map((imported) => `${path.relative(SOURCE_ROOT, filePath)} -> ${path.relative(SOURCE_ROOT, imported)}`),
      ),
    );

    assert.deepEqual(violations, []);
  });

  test('the import check sees the imports of a collector file', () => {
    const imported = listImportedFiles(path.join(SOURCE_ROOT, 'collectors/source-walker.ts')).map((filePath) => findLayer(filePath));

    assert.ok(imported.includes('snapshot'));
    assert.ok(imported.includes('collectors'));
  });
});
