import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/ReportApi.ts': `
export interface ReportApi {
  loadChains(ids: number[]): Promise<string[]>;
  loadTotals(ids: number[]): Promise<number>;
  exportChains(ids: number[]): Promise<void>;
}
`,
  'src/GraphqlReportApi.ts': `
import type { ReportApi } from './ReportApi.ts';

export class GraphqlReportApi implements ReportApi {
  async loadChains(ids: number[]) {
    return ids.map(String);
  }

  async loadTotals(ids: number[]) {
    return ids.length;
  }

  async exportChains(ids: number[]) {}
}
`,
  'src/ReportService.ts': `
import type { ReportApi } from './ReportApi.ts';

export class ReportService {
  constructor(
    private readonly picked: Pick<ReportApi, 'loadChains'>,
    private readonly partial: Partial<ReportApi>,
    private readonly frozen: Readonly<ReportApi>,
    private readonly omitted: Omit<ReportApi, 'exportChains'>,
    private readonly byName: Record<string, ReportApi>,
  ) {}

  loadChains(ids: number[]) {
    return this.picked.loadChains(ids);
  }

  loadTotals(ids: number[]) {
    return this.partial.loadTotals?.(ids);
  }

  exportChains(ids: number[]) {
    return this.frozen.exportChains(ids);
  }

  loadOmitted(ids: number[]) {
    return this.omitted.loadTotals(ids);
  }

  loadByName(ids: number[]) {
    return this.byName.main.loadChains(ids);
  }
}
`,
});

function listCalls(from: string): string[] {
  return SNAPSHOT.edges.filter((edge) => edge.from === from && edge.kind === 'calls').map((edge) => edge.to).sort();
}

test('a call through Pick of an interface reaches the interface method', () => {
  assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadChains'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
});

test('a call through Partial of an interface reaches the interface method', () => {
  assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadTotals'), ['ts:src/ReportApi.ts:ReportApi.loadTotals']);
});

test('a call through Readonly of an interface reaches the interface method', () => {
  assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.exportChains'), ['ts:src/ReportApi.ts:ReportApi.exportChains']);
});

test('a call through Omit of an interface reaches the interface method', () => {
  assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadOmitted'), ['ts:src/ReportApi.ts:ReportApi.loadTotals']);
});

test('a call through a Record of interfaces reaches the interface method', () => {
  assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadByName'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
});
