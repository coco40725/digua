import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/port.ts': `
export interface SyncPort {
  save(text: string): Promise<void>;
  load(): Promise<string>;
  clear(): void;
}
`,
  'src/api.ts': `
export function saveText(text: string) {
  return fetch('/api/save', { method: 'POST', body: text });
}

export function loadText() {
  return fetch('/api/load');
}

export function clearText() {
  return fetch('/api/clear');
}
`,
  'src/session.ts': `
import type { SyncPort } from './port';
import { clearText, loadText, saveText } from './api';

export function createPort(): SyncPort {
  return {
    save: (text) => saveText(text),
    load: loadText,
    clear() {
      void clearText();
    },
  };
}

export function flush(port: SyncPort) {
  return port.save('draft');
}
`,
  'src/memoryPort.ts': `
import type { SyncPort } from './port';

export const memoryPort: SyncPort = {
  save: async () => undefined,
  load: async () => '',
  clear: () => undefined,
};
`,
  'src/ClassPort.ts': `
import type { SyncPort } from './port';

export class ClassPort implements SyncPort {
  async save() {}

  async load() {
    return '';
  }

  clear() {}
}
`,
  'src/scratch.ts': `
import type { SyncPort } from './port';
import { saveText } from './api';

const nested = { port: { save: async () => { await saveText('scratch'); }, load: async () => '', clear: () => undefined } satisfies SyncPort };

export default nested;
`,
});

const listImplementations = (from: string) => SNAPSHOT.edges.filter((edge) => edge.from === from && edge.kind === 'implements').map((edge) => `${edge.to} ${edge.resolution}`).sort();

test('a class that implements an interface is an exact implementation', () => {
  assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/ClassPort.ts:ClassPort.load exact'));
});

test('an object typed as an interface is a structural implementation', () => {
  assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/memoryPort.ts:memoryPort.load structural'));
});

test('a returned object member that names a function implements with that function structurally', () => {
  assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/api.ts:loadText structural'));
});

test('an inline member of a returned object is implemented by the function that builds the object', () => {
  assert.deepEqual(listImplementations('ts:src/port.ts:SyncPort.save'), ['ts:src/ClassPort.ts:ClassPort.save exact', 'ts:src/memoryPort.ts:memoryPort.save structural', 'ts:src/session.ts:createPort structural']);
  assert.deepEqual(listImplementations('ts:src/port.ts:SyncPort.clear'), ['ts:src/ClassPort.ts:ClassPort.clear exact', 'ts:src/memoryPort.ts:memoryPort.clear structural', 'ts:src/session.ts:createPort structural']);
});

test('the builder of an inline member still reaches the functions the member calls', () => {
  const calls = SNAPSHOT.edges.filter((edge) => edge.from === 'ts:src/session.ts:createPort' && edge.kind === 'calls').map((edge) => edge.to);

  assert.ok(calls.includes('ts:src/api.ts:saveText') && calls.includes('ts:src/api.ts:clearText'));
});

test('an inline member with no declared symbol around it is not linked to anything', () => {
  assert.deepEqual(SNAPSHOT.edges.filter((edge) => edge.kind === 'implements' && edge.evidence?.path === 'src/scratch.ts'), []);
});

test('a call through the interface reaches the interface member', () => {
  assert.ok(SNAPSHOT.edges.some((edge) => edge.from === 'ts:src/session.ts:flush' && edge.to === 'ts:src/port.ts:SyncPort.save' && edge.kind === 'calls'));
});
