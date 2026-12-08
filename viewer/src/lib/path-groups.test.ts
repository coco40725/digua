import { describe, expect, it } from 'vitest';
import { groupEntriesByEnd, groupPaths, type PathEnd, type PathEntry } from './path-groups';
import type { TouchedPathKind } from './report-model';
import type { ImpactPath, ReviewUnit } from './review-units';

const makeRoutePath = (label: string, routeKind: TouchedPathKind, changeCount: number): ImpactPath => ({
  key: `page:/records/:id|${routeKind}|${label}`, changeKey: '', symbolIds: [], names: [], label, routeKind,
  changeKeys: Array.from({ length: changeCount }, (_, index) => `change${index}`),
});

const unit: ReviewUnit = {
  key: 'page:/records/:id', kind: 'page', title: '/records/:id', isTest: false, changeKeys: [], tables: [],
  paths: [makeRoutePath('Query.record', 'api', 3), makeRoutePath('Mutation.saveCells', 'api', 1), makeRoutePath('沒接到已知 API 的前端改動', 'screen', 2)],
};

describe('groupPaths', () => {
  it('依路徑種類分成 API、畫面兩組，每條路徑自己一列，寫出碰到幾個改動', () => {
    const groups = groupPaths(unit);

    expect(groups.map((group) => group.label)).toEqual(['API', '畫面']);
    expect(groups[0]?.clusters.map((cluster) => cluster.label)).toEqual(['Query.record · 3 個改動', 'Mutation.saveCells · 1 個改動']);
    expect(groups.every((group) => group.clusters.every((cluster) => cluster.entries.length === 1))).toBe(true);
  });

  it('編號照路徑在單位裡的順序，群組勾選用得到全部的路徑', () => {
    const groups = groupPaths(unit);

    expect(groups.flatMap((group) => group.entries.map((entry) => entry.number))).toEqual([1, 2, 3]);
  });
});

describe('groupEntriesByEnd', () => {
  const ends: Record<string, PathEnd> = {
    first: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldRow', tone: 'modified' },
    second: { file: 'web/src/form/useSubmit.ts', symbol: 'ts:useSubmit', tone: 'modified' },
    third: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldRow', tone: 'modified' },
    fourth: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldBox', tone: 'added' },
  };
  const entries: PathEntry[] = Object.keys(ends).map((key, index) => ({ path: { key, changeKey: '', symbolIds: [], names: [], label: key }, number: index + 1, label: key }));

  it('依終點所在的檔案分群，順序照第一次出現；每個方法的改動只算一次', () => {
    const clusters = groupEntriesByEnd('group', entries, (path) => ends[path.key] ?? { file: '', symbol: '' });

    expect(clusters.map((cluster) => [cluster.label, cluster.entries.map((entry) => entry.number)])).toEqual([['FieldRow.tsx', [1, 3, 4]], ['useSubmit.ts', [2]]]);
    expect(clusters[0]?.tones).toEqual([{ tone: 'added', count: 1 }, { tone: 'modified', count: 1 }]);
  });
});
