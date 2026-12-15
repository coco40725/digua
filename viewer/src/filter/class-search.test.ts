import { describe, expect, it } from 'vitest';
import { findClasses } from './class-search';
import type { SystemClass, SystemProject } from '../view-data/architecture';
import { createFlatGroups, createViewData } from '../test/view-data-fixtures';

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

describe('findClasses', () => {
  it('不分大小寫找名稱，字首相符的排前面，再依名字長短', () => {
    expect(findClasses(report, 'report').map((hit) => hit.name)).toEqual(['ReportQueries', 'ReportPage.tsx', 'useReport.ts']);
  });

  it('結果帶專案和局部圖用的 id', () => {
    expect(findClasses(report, 'query')[0]).toEqual({ id: 'class:cs:Ims.Api.GraphQL.Query', name: 'Query', project: 'Ims.Api', path: 'backend/Query.cs' });
  });

  it('名字裡的單字開頭拼起來也算，像 localstorage 找得到 localUnsavedStorage.ts', () => {
    const storage = makeProjects([makeClass('ts:a/localUnsavedStorage.ts', 'localUnsavedStorage.ts', 'a/localUnsavedStorage.ts', []), makeClass('ts:a/calendar.ts', 'calendar.ts', 'a/calendar.ts', [])]);

    expect(findClasses(storage, 'localstorage').map((hit) => hit.name)).toEqual(['localUnsavedStorage.ts']);
    expect(findClasses(storage, 'local storage').map((hit) => hit.name)).toEqual(['localUnsavedStorage.ts']);
  });

  it('名字對不到時找成員和路徑，結果寫出對到的成員，排在名字對到的後面', () => {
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

  it('沒有輸入時不列任何結果，結果有上限', () => {
    expect(findClasses(report, '  ')).toEqual([]);
    expect(findClasses(report, 'r', 2)).toHaveLength(2);
  });
});
