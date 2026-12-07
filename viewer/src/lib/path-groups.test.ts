import { describe, expect, it } from 'vitest';
import { groupPaths } from './path-groups';
import type { GraphNode, ImpactReport } from './report-model';
import type { ImpactPath, ReviewUnit } from './review-units';

const node = (id: string, path: string, change?: GraphNode['change']): GraphNode => ({ id, name: id.split(':').at(-1) ?? id, layer: 'frontend', location: { path, start_line: 1, end_line: 2 }, change });

const nodes: GraphNode[] = [
  { id: 'page:/records/:id', name: '/records/:id', layer: 'page', location: { path: 'web/src/pages/RecordPage.tsx', start_line: 1, end_line: 2 } },
  node('ts:FieldRow', 'web/src/form/FieldRow.tsx', 'body'),
  node('ts:FieldBox', 'web/src/form/FieldRow.tsx', 'added'),
  node('ts:useSubmit', 'web/src/form/useSubmit.ts', 'body'),
];

const makePath = (changeId: string, via: string): ImpactPath => ({
  key: `${changeId}|${via}`, changeKey: changeId, symbolIds: ['page:/records/:id', via, changeId], names: ['/records/:id', via, changeId], label: changeId,
});

const unit: ReviewUnit = {
  key: 'page:/records/:id', kind: 'page', title: '/records/:id', isTest: false, changeKeys: [], tables: [],
  paths: [makePath('ts:FieldRow', 'ts:A'), makePath('ts:useSubmit', 'ts:A'), makePath('ts:FieldRow', 'ts:B'), makePath('ts:FieldBox', 'ts:A')],
};

const report = { graph: { nodes, edges: [], truncated: false } } as unknown as ImpactReport;

describe('groupPaths 的第二層', () => {
  it('依路徑終點的改動所在的檔案分組，順序照第一次出現', () => {
    const [group] = groupPaths(unit, report);

    expect(group?.label).toBe('只在前端');
    expect(group?.clusters.map((cluster) => [cluster.label, cluster.entries.map((entry) => entry.number)])).toEqual([
      ['FieldRow.tsx', [1, 3, 4]],
      ['useSubmit.ts', [2]],
    ]);
  });

  it('群組記著完整路徑和改動徽章：每個改到的方法只算一次', () => {
    const [cluster] = groupPaths(unit, report)[0]?.clusters ?? [];

    expect(cluster?.path).toBe('web/src/form/FieldRow.tsx');
    expect(cluster?.tones).toEqual([{ tone: 'added', count: 1 }, { tone: 'modified', count: 1 }]);
  });

  it('第一層的 entries 照舊是全部的路徑，群組勾選和全選用得到', () => {
    const [group] = groupPaths(unit, report);

    expect(group?.entries.map((entry) => entry.number)).toEqual([1, 2, 3, 4]);
  });
});
