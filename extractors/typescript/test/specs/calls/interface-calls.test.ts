import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/ReportApi.ts': `
export interface ReportApi {
  loadChains(ids: number[]): Promise<string[]>;
  loadTotals: (ids: number[]) => Promise<number>;
}
`,
  'src/CellAccess.ts': `
export type CellAccess<Content> = {
  writeCell(content: Content): void;
};
`,
  'src/reportCalls.ts': `
import type { ReportApi } from './ReportApi.ts';

async function loadChains(ids: number[]) {
  return ids.map(String);
}

async function countTotals(ids: number[]) {
  return ids.length;
}

export const graphqlReportApi: ReportApi = { loadChains, loadTotals: countTotals };
`,
  'src/cellAccess.ts': `
import type { CellAccess } from './CellAccess.ts';

function writeFormCell(content: string) {
  return content;
}

export const formCellAccess = { writeCell: writeFormCell } satisfies CellAccess<string>;
`,
  'src/ClassReportApi.ts': `
import type { ReportApi } from './ReportApi.ts';

export class ClassReportApi implements ReportApi {
  async loadChains(ids: number[]) {
    return ids.map(String);
  }

  async loadTotals(ids: number[]) {
    return ids.length;
  }
}
`,
  'src/unrelated.ts': `
async function loadOtherChains(ids: number[]) {
  return ids.map(String);
}

export const otherApi = { loadChains: loadOtherChains };

export function loadOther() {
  return otherApi.loadChains([1]);
}
`,
  'src/ReportService.ts': `
import type { ReportApi } from './ReportApi.ts';
import type { CellAccess } from './CellAccess.ts';

export class ReportService {
  #reportApi: ReportApi;
  #cells: CellAccess<string>;

  constructor(reportApi: ReportApi, cells: CellAccess<string>) {
    this.#reportApi = reportApi;
    this.#cells = cells;
  }

  loadChains(ids: number[]) {
    return this.#reportApi.loadChains(ids);
  }

  loadTotals(ids: number[]) {
    return this.#reportApi.loadTotals(ids);
  }

  writeCell(content: string) {
    this.#cells.writeCell(content);
  }
}
`,
  'src/forms.ts': `
function localizeForm(name: string, locale: string) {
  return \`\${locale}:\${name}\`;
}

class FormService {
  constructor(readonly spec: string) {}
}

function createSpec() {
  return 'spec';
}

const DEFINITIONS = ['a', 'b'];

const FORMS_BY_LOCALE = { zh: DEFINITIONS.map((name) => localizeForm(name, 'zh')) };

export const FORMS = FORMS_BY_LOCALE.zh;

export const formService = new FormService(createSpec());
`,
  'src/FormList.tsx': `
import { FORMS } from './forms.ts';

export function FormList() {
  return <ul>{FORMS.map((form) => <li key={form}>{form}</li>)}</ul>;
}
`,
});

function listEdges(from: string, kind: string): string[] {
  return SNAPSHOT.edges.filter((edge) => edge.from === from && edge.kind === kind).map((edge) => edge.to).sort();
}

describe('功能：找出誰呼叫誰', () => {
  describe('規則：一般的呼叫會連到被呼叫的程式，包括別的專案；框架自己的方法不列', () => {
    test('函式放進沒標型別的物件再呼叫，照樣連到那個函式', () => {
      assert.ok(listEdges('ts:src/unrelated.ts:loadOther', 'calls').includes('ts:src/unrelated.ts:loadOtherChains'));
    });
  });

  describe('規則：前端呼叫介面的方法，會連到那個介面方法', () => {
    test('報表服務手上只有介面，呼叫載入時連到介面的方法', () => {
      assert.deepEqual(listEdges('ts:src/ReportService.ts:ReportService.loadChains', 'calls'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
    });
  });

  describe('規則：前端的介面方法會接到填進去的函式，沒宣告關係的同名函式不接', () => {
    test('物件把計算總數的函式填進「載入總數」，介面方法接到那個函式', () => {
      assert.ok(listEdges('ts:src/ReportApi.ts:ReportApi.loadTotals', 'implements').includes('ts:src/reportCalls.ts:countTotals'));
    });

    test('物件用 `satisfies` 標型別，介面方法一樣接到填進去的函式', () => {
      assert.deepEqual(listEdges('ts:src/CellAccess.ts:CellAccess.writeCell', 'implements'), ['ts:src/cellAccess.ts:writeFormCell']);
      assert.deepEqual(listEdges('ts:src/ReportService.ts:ReportService.writeCell', 'calls'), ['ts:src/CellAccess.ts:CellAccess.writeCell']);
    });

    test('類別實作的和照介面填的物件都接上；只是方法同名、沒有宣告關係的物件不接', () => {
      assert.deepEqual(listEdges('ts:src/ReportApi.ts:ReportApi.loadChains', 'implements'), ['ts:src/ClassReportApi.ts:ClassReportApi.loadChains', 'ts:src/reportCalls.ts:loadChains']);
    });
  });

  describe('規則：載入檔案時就要計算的常數會列出來，只放固定值的不列', () => {
    test('建立表單清單時呼叫的翻譯函式，算在那個常數上，用到清單的元件也連得到它', () => {
      assert.deepEqual(listEdges('ts:src/forms.ts:FORMS_BY_LOCALE', 'calls'), ['ts:src/forms.ts:localizeForm']);
      assert.ok(listEdges('ts:src/forms.ts:formService', 'calls').includes('ts:src/forms.ts:createSpec'));
      assert.deepEqual(listEdges('ts:src/forms.ts:FORMS', 'references'), ['ts:src/forms.ts:FORMS_BY_LOCALE']);
      assert.ok(listEdges('ts:src/FormList.tsx:FormList', 'references').includes('ts:src/forms.ts:FORMS'));
    });
  });
});
