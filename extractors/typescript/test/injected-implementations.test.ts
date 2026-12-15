import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/port.ts': `
export interface SyncPort {
  save(text: string): Promise<void>;
  load(): Promise<string>;
}
`,
  'src/api.ts': `
export function saveText(text: string) {
  return fetch('/api/save', { method: 'POST', body: text });
}

export function loadText() {
  return fetch('/api/load');
}
`,
  'src/session.ts': `
import type { SyncPort } from './port';
import { loadText, saveText } from './api';

export function createPort(): SyncPort {
  return {
    save: (text) => saveText(text),
    load: loadText,
  };
}

export function flush(port: SyncPort) {
  return port.save('draft');
}
`,
});

const hasEdge = (from: string, to: string, kind: string, resolution: string) => SNAPSHOT.edges.some((edge) => edge.from === from && edge.to === to && edge.kind === kind && edge.resolution === resolution);

test('an object returned as an interface links each member to what it runs', () => {
  assert.ok(hasEdge('ts:src/port.ts:SyncPort.save', 'ts:src/api.ts:saveText', 'implements', 'delegate'));
  assert.ok(hasEdge('ts:src/port.ts:SyncPort.load', 'ts:src/api.ts:loadText', 'implements', 'exact'));
});

test('a call through the interface reaches the interface member', () => {
  assert.ok(hasEdge('ts:src/session.ts:flush', 'ts:src/port.ts:SyncPort.save', 'calls', 'exact'));
});
