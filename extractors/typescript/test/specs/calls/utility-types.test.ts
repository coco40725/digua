import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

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

describe('功能：找出誰呼叫誰', () => {
  describe('規則：前端呼叫介面的方法，會連到那個介面方法', () => {
    test('型別寫成 `Pick`，照樣連得到', () => {
      assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadChains'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
    });

    test('型別寫成 `Partial`，照樣連得到', () => {
      assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadTotals'), ['ts:src/ReportApi.ts:ReportApi.loadTotals']);
    });

    test('型別寫成 `Readonly`，照樣連得到', () => {
      assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.exportChains'), ['ts:src/ReportApi.ts:ReportApi.exportChains']);
    });

    test('型別寫成 `Omit`，照樣連得到', () => {
      assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadOmitted'), ['ts:src/ReportApi.ts:ReportApi.loadTotals']);
    });

    test('介面放在 `Record` 裡用名稱取出來呼叫，照樣連得到', () => {
      assert.deepEqual(listCalls('ts:src/ReportService.ts:ReportService.loadByName'), ['ts:src/ReportApi.ts:ReportApi.loadChains']);
    });
  });
});
