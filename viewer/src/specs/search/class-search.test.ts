import { describe, expect, it } from 'vitest';
import { findClasses } from '../../filter/class-search';
import { isSearchMatch } from '../../filter/search-match';
import type { SystemClass, SystemProject } from '../../view-data/architecture';
import { createFlatGroups, createViewData } from '../../test/view-data-fixtures';

const makeClass = (key: string, name: string, path: string, members: string[] = []): SystemClass => ({ key, name, path, members });
const makeProjects = (classes: SystemClass[]) => {
  const single = [{ name: 'frontend', path: 'frontend', region: 'frontend', modules: [{ name: 'src', classes }] }] as unknown as SystemProject[];

  return createViewData({ architecture: { map: { projects: single, links: [] }, groups: createFlatGroups(single) } });
};

const projects = [
  { name: 'frontend', path: 'frontend', region: 'frontend', modules: [{ name: 'src/insight', classes: [makeClass('ts:frontend/src/insight/ReportPage.tsx', 'ReportPage.tsx', 'frontend/src/insight/ReportPage.tsx'), makeClass('ts:frontend/src/insight/useReport.ts', 'useReport.ts', 'frontend/src/insight/useReport.ts')] }] },
  { name: 'Ims.Api', path: 'Ims.Api', region: 'backend', modules: [{ name: 'Ims.Api.GraphQL', classes: [makeClass('cs:Ims.Api.GraphQL.ReportQueries', 'ReportQueries', 'backend/ReportQueries.cs'), makeClass('cs:Ims.Api.GraphQL.Query', 'Query', 'backend/Query.cs')] }] },
] as unknown as SystemProject[];
const report = createViewData({ architecture: { map: { projects, links: [] }, groups: createFlatGroups(projects) } });

describe('功能：搜尋', () => {
  describe('規則：打名字的一部分就找得到，不分大小寫，也可以只打每個單字的開頭', () => {
    it('打 `localstorage`：找得到 `useLocalStorage` 和 `local_storage.ts`', () => {
      expect(isSearchMatch('useLocalStorage', 'localstorage')).toBe(true);
      expect(isSearchMatch('local_storage.ts', 'localstorage')).toBe(true);
    });

    it('名字中間多了別的單字：打 `localstorage` 還是找得到 `localUnsavedStorage.ts`', () => {
      expect(isSearchMatch('localUnsavedStorage.ts', 'localstorage')).toBe(true);
      expect(isSearchMatch('FormLocalUnsavedStorage.read', 'locstor')).toBe(true);
    });

    it('只有零散的字母對得上：打 `storage` 找不到 `STORE_ANSWERS.get`', () => {
      expect(isSearchMatch('STORE_ANSWERS.get', 'storage')).toBe(false);
      expect(isSearchMatch('calendar.ts', 'localstorage')).toBe(false);
    });

    it('用空白隔開兩個字：順序可以反過來，但兩個都要對到', () => {
      expect(isSearchMatch('localUnsavedStorage.ts', 'storage local')).toBe(true);
      expect(isSearchMatch('localUnsavedStorage.ts', 'storage session')).toBe(false);
    });

    it('從整份報告裡搜尋：`localstorage` 和 `local storage` 都只列出 `localUnsavedStorage.ts`', () => {
      const storage = makeProjects([makeClass('ts:a/localUnsavedStorage.ts', 'localUnsavedStorage.ts', 'a/localUnsavedStorage.ts', []), makeClass('ts:a/calendar.ts', 'calendar.ts', 'a/calendar.ts', [])]);

      expect(findClasses(storage, 'localstorage').map((hit) => hit.name)).toEqual(['localUnsavedStorage.ts']);
      expect(findClasses(storage, 'local storage').map((hit) => hit.name)).toEqual(['localUnsavedStorage.ts']);
    });
  });

  describe('規則：名字對到的排前面，名字對不到才看成員和檔案路徑', () => {
    it('打 `report`：`report` 開頭的兩個排在 `useReport.ts` 前面', () => {
      expect(findClasses(report, 'report').map((hit) => hit.name)).toEqual(['ReportQueries', 'ReportPage.tsx', 'useReport.ts']);
    });

    it('打 `storage`：先列檔名有的，再列成員有的並寫出是哪個成員，最後列路徑有的', () => {
      const storage = makeProjects([
        makeClass('ts:a/forms.ts', 'forms.ts', 'a/forms.ts', ['FormLocalUnsavedStorage.read']),
        makeClass('ts:a/storage/index.ts', 'index.ts', 'a/storage/index.ts', []),
        makeClass('ts:a/storageKeys.ts', 'storageKeys.ts', 'a/storageKeys.ts', []),
      ]);

      expect(findClasses(storage, 'storage').map((hit) => [hit.name, hit.member])).toEqual([
        ['storageKeys.ts', undefined],
        ['forms.ts', 'FormLocalUnsavedStorage.read'],
        ['index.ts', undefined],
      ]);
    });
  });

  describe('規則：每筆結果寫出屬於哪個專案、在哪個檔案', () => {
    it('打 `query`：第一筆是 `Query`，寫著專案 `Ims.Api` 和檔案路徑', () => {
      expect(findClasses(report, 'query')[0]).toEqual({ id: 'class:cs:Ims.Api.GraphQL.Query', name: 'Query', project: 'Ims.Api', path: 'backend/Query.cs' });
    });
  });

  describe('規則：沒打字就不列結果，結果太多時只列前面幾筆', () => {
    it('只打空白：什麼都不列；上限設 2 筆時只列 2 筆', () => {
      expect(findClasses(report, '  ')).toEqual([]);
      expect(findClasses(report, 'r', 2)).toHaveLength(2);
    });
  });
});
