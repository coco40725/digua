import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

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

test('a call through an interface reaches the interface method', () => {
  assert.deepEqual(listEdges('ts:src/ReportService.ts:ReportService.loadChains', 'calls'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
});

test('an object annotated with an interface implements its shorthand members', () => {
  assert.ok(listEdges('ts:src/ReportApi.ts:ReportApi.loadChains', 'implements').includes('ts:src/reportCalls.ts:loadChains'));
});

test('a property whose value names a function implements the interface method with that function', () => {
  assert.ok(listEdges('ts:src/ReportApi.ts:ReportApi.loadTotals', 'implements').includes('ts:src/reportCalls.ts:countTotals'));
});

test('an object that satisfies a type alias implements its members', () => {
  assert.deepEqual(listEdges('ts:src/CellAccess.ts:CellAccess.writeCell', 'implements'), ['ts:src/cellAccess.ts:writeFormCell']);
  assert.deepEqual(listEdges('ts:src/ReportService.ts:ReportService.writeCell', 'calls'), ['ts:src/CellAccess.ts:CellAccess.writeCell']);
});

test('a class that implements an interface links each method', () => {
  assert.ok(listEdges('ts:src/ReportApi.ts:ReportApi.loadChains', 'implements').includes('ts:src/ClassReportApi.ts:ClassReportApi.loadChains'));
});

test('an object with the same member name but no interface is not linked', () => {
  assert.deepEqual(listEdges('ts:src/ReportApi.ts:ReportApi.loadChains', 'implements'), ['ts:src/ClassReportApi.ts:ClassReportApi.loadChains', 'ts:src/reportCalls.ts:loadChains']);
});

test('a call through an untyped object whose property names a function reaches that function', () => {
  assert.ok(listEdges('ts:src/unrelated.ts:loadOther', 'calls').includes('ts:src/unrelated.ts:loadOtherChains'));
});

test('calls made while a module initializes belong to the const they fill', () => {
  assert.deepEqual(listEdges('ts:src/forms.ts:FORMS_BY_LOCALE', 'calls'), ['ts:src/forms.ts:localizeForm']);
  assert.ok(listEdges('ts:src/forms.ts:formService', 'calls').includes('ts:src/forms.ts:createSpec'));
  assert.deepEqual(listEdges('ts:src/forms.ts:FORMS', 'references'), ['ts:src/forms.ts:FORMS_BY_LOCALE']);
  assert.ok(listEdges('ts:src/FormList.tsx:FormList', 'references').includes('ts:src/forms.ts:FORMS'));
});
