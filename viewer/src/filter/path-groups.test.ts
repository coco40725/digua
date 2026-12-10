import { describe, expect, it } from 'vitest';
import { groupEntriesByEnd, groupPaths, listShownEntries, SHOWN_PATH_LIMIT, type PathEnd, type PathEntry } from './path-groups';
import type { TouchedPathKind } from '../view-data/view-data';
import type { ImpactPath, ReviewUnit } from '../view-data/review-units';
import { importInLocale } from '../test/import-in-locale';

const makeRoutePath = (label: string, routeKind: TouchedPathKind, changeCount: number): ImpactPath => ({
  key: `page:/records/:id|${routeKind}|${label}`, changeKey: '', symbolIds: [], names: [], label, routeKind,
  changeKeys: Array.from({ length: changeCount }, (_, index) => `change${index}`),
});

const unit: ReviewUnit = {
  key: 'page:/records/:id', kind: 'page', title: '/records/:id', isTest: false, changeKeys: [], tables: [],
  paths: [makeRoutePath('Query.record', 'api', 3), makeRoutePath('Mutation.saveCells', 'api', 1), makeRoutePath('畫面改動', 'screen', 2)],
};

describe('groupPaths', () => {
  it('依路徑種類分成 API、畫面兩組，每條路徑自己一列，名稱不夾改動數', () => {
    const groups = groupPaths(unit);

    expect(groups.map((group) => group.label)).toEqual(['API', '畫面']);
    expect(groups[0]?.clusters.map((cluster) => cluster.label)).toEqual(['Query.record', 'Mutation.saveCells']);
    expect(groups.every((group) => group.clusters.every((cluster) => cluster.entries.length === 1))).toBe(true);
  });

  it('群組的 key 不跟著語言變，展開狀態換了語言還對得上', async () => {
    const english = await importInLocale('en', () => import('./path-groups'));
    const translated = english.groupPaths(unit);

    expect(translated.map((group) => group.label)).toEqual(['APIs', 'Screens']);
    expect(translated.map((group) => group.key)).toEqual(groupPaths(unit).map((group) => group.key));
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

describe('listShownEntries', () => {
  const entries: PathEntry[] = Array.from({ length: SHOWN_PATH_LIMIT + 3 }, (_, index) => ({ path: makeRoutePath(`Query.field${index}`, 'api', 1), number: index + 1, label: `Query.field${index}` }));

  it('先只顯示前幾條，其餘算出還有幾條', () => {
    const listed = listShownEntries(entries, () => false, false);

    expect(listed.shown).toHaveLength(SHOWN_PATH_LIMIT);
    expect(listed.hiddenCount).toBe(3);
  });

  it('勾著的路徑排在後面也照樣顯示，不會被藏起來', () => {
    const lastKey = entries.at(-1)?.path.key;
    const listed = listShownEntries(entries, (key) => key === lastKey, false);

    expect(listed.shown.map((entry) => entry.path.key)).toContain(lastKey);
    expect(listed.hiddenCount).toBe(2);
  });

  it('展開之後全部顯示', () => {
    expect(listShownEntries(entries, () => false, true)).toEqual({ shown: entries, hiddenCount: 0 });
  });
});
