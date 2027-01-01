import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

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

describe('功能：找出誰呼叫誰', () => {
  describe('規則：前端呼叫介面的方法，會連到那個介面方法', () => {
    test('介面從參數傳進來，呼叫儲存時連到介面的方法', () => {
      assert.ok(SNAPSHOT.edges.some((edge) => edge.from === 'ts:src/session.ts:flush' && edge.to === 'ts:src/port.ts:SyncPort.save' && edge.kind === 'calls'));
    });
  });

  describe('規則：前端的介面方法會接到填進去的函式，沒宣告關係的同名函式不接', () => {
    test('函式回傳的物件填了載入函式，介面方法接到那個函式', () => {
      assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/api.ts:loadText structural'));
    });

    test('內容直接寫在回傳的物件裡時，介面方法接到建立物件的函式', () => {
      assert.deepEqual(listImplementations('ts:src/port.ts:SyncPort.save'), ['ts:src/ClassPort.ts:ClassPort.save exact', 'ts:src/memoryPort.ts:memoryPort.save structural', 'ts:src/session.ts:createPort structural']);
      assert.deepEqual(listImplementations('ts:src/port.ts:SyncPort.clear'), ['ts:src/ClassPort.ts:ClassPort.clear exact', 'ts:src/memoryPort.ts:memoryPort.clear structural', 'ts:src/session.ts:createPort structural']);
    });

    test('建立物件的函式，連得到物件裡面呼叫的儲存和清除', () => {
      const calls = SNAPSHOT.edges.filter((edge) => edge.from === 'ts:src/session.ts:createPort' && edge.kind === 'calls').map((edge) => edge.to);

      assert.ok(calls.includes('ts:src/api.ts:saveText') && calls.includes('ts:src/api.ts:clearText'));
    });

    test('物件外面找不到有名字的函式時，不拉連線', () => {
      assert.deepEqual(SNAPSHOT.edges.filter((edge) => edge.kind === 'implements' && edge.evidence?.path === 'src/scratch.ts'), []);
    });
  });

  describe('規則：只有 class 宣告的才算「實作」，照介面填的物件另外標記', () => {
    test('類別寫了 `implements`，記成實作', () => {
      assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/ClassPort.ts:ClassPort.load exact'));
    });

    test('物件只標了介面型別，記成「結構相同」，不記成實作', () => {
      assert.ok(listImplementations('ts:src/port.ts:SyncPort.load').includes('ts:src/memoryPort.ts:memoryPort.load structural'));
    });
  });
});
