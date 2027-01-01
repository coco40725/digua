import { describe, expect, it } from 'vitest';
import { groupEntriesByEnd, groupPaths, listShownEntries, SHOWN_PATH_LIMIT, type PathEnd, type PathEntry } from '../../filter/path-groups';
import type { TouchedPathKind } from '../../view-data/view-data';
import type { ImpactPath, ReviewUnit } from '../../view-data/review-units';
import { importInLocale } from '../../test/import-in-locale';

const makeRoutePath = (label: string, routeKind: TouchedPathKind, changeCount: number): ImpactPath => ({
  key: `page:/records/:id|${routeKind}|${label}`, changeKey: '', symbolIds: [], names: [], label, routeKind,
  changeKeys: Array.from({ length: changeCount }, (_, index) => `change${index}`),
});

const unit: ReviewUnit = {
  key: 'page:/records/:id', kind: 'page', title: '/records/:id', isTest: false, changeKeys: [], tables: [],
  paths: [makeRoutePath('Query.record', 'api', 3), makeRoutePath('Mutation.saveCells', 'api', 1), makeRoutePath('畫面改動', 'screen', 2)],
};

const ends: Record<string, PathEnd> = {
  first: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldRow', tone: 'modified' },
  second: { file: 'web/src/form/useSubmit.ts', symbol: 'ts:useSubmit', tone: 'modified' },
  third: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldRow', tone: 'modified' },
  fourth: { file: 'web/src/form/FieldRow.tsx', symbol: 'ts:FieldBox', tone: 'added' },
};
const entries: PathEntry[] = Object.keys(ends).map((key, index) => ({ path: { key, changeKey: '', symbolIds: [], names: [], label: key }, number: index + 1, label: key }));

const routeEntries: PathEntry[] = Array.from({ length: SHOWN_PATH_LIMIT + 3 }, (_, index) => ({ path: makeRoutePath(`Query.field${index}`, 'api', 1), number: index + 1, label: `Query.field${index}` }));

describe('功能：MR 審核的路徑', () => {
  describe('規則：路徑分成 API 和畫面兩組，每條路徑自己一列', () => {
    it('`Query.record`、`Mutation.saveCells` 放在 API 組，其他放畫面組，名稱裡不夾改動數', () => {
      const groups = groupPaths(unit);

      expect(groups.map((group) => group.label)).toEqual(['API', '畫面']);
      expect(groups[0]?.clusters.map((cluster) => cluster.label)).toEqual(['Query.record', 'Mutation.saveCells']);
      expect(groups.every((group) => group.clusters.every((cluster) => cluster.entries.length === 1))).toBe(true);
    });

    it('三條路徑編成 1、2、3，跟頁面裡的順序一樣', () => {
      const groups = groupPaths(unit);

      expect(groups.flatMap((group) => group.entries.map((entry) => entry.number))).toEqual([1, 2, 3]);
    });

    it('走到同一個檔案的路徑歸一群，同一個方法的改動只算一次', () => {
      const clusters = groupEntriesByEnd('group', entries, (path) => ends[path.key] ?? { file: '', symbol: '' });

      expect(clusters.map((cluster) => [cluster.label, cluster.entries.map((entry) => entry.number)])).toEqual([['FieldRow.tsx', [1, 3, 4]], ['useSubmit.ts', [2]]]);
      expect(clusters[0]?.tones).toEqual([{ tone: 'added', count: 1 }, { tone: 'modified', count: 1 }]);
    });
  });

  describe('規則：路徑很多時先列前幾條，寫出還有幾條，按了才全部展開', () => {
    it('8 條先列 5 條，寫還有 3 條', () => {
      const listed = listShownEntries(routeEntries, () => false, false);

      expect(listed.shown).toHaveLength(SHOWN_PATH_LIMIT);
      expect(listed.hiddenCount).toBe(3);
    });

    it('勾著的路徑排在後面，也照樣列出來', () => {
      const lastKey = routeEntries.at(-1)?.path.key;
      const listed = listShownEntries(routeEntries, (key) => key === lastKey, false);

      expect(listed.shown.map((entry) => entry.path.key)).toContain(lastKey);
      expect(listed.hiddenCount).toBe(2);
    });

    it('展開之後全部列出', () => {
      expect(listShownEntries(routeEntries, () => false, true)).toEqual({ shown: routeEntries, hiddenCount: 0 });
    });
  });

  describe('規則：換畫面語言，路徑清單展開的地方不會收起來', () => {
    it('中文切成英文，同一組還是展開的', async () => {
      const english = await importInLocale('en', () => import('../../filter/path-groups'));
      const translated = english.groupPaths(unit);

      expect(translated.map((group) => group.label)).toEqual(['APIs', 'Screens']);
      expect(translated.map((group) => group.key)).toEqual(groupPaths(unit).map((group) => group.key));
    });
  });
});
