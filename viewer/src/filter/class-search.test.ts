import { describe, expect, it } from 'vitest';
import { findClasses } from './class-search';
import type { SystemClass, SystemProject } from '../view-data/architecture';
import { createFlatGroups, createViewData } from '../test/view-data-fixtures';

const makeClass = (key: string, name: string, path: string): SystemClass => ({ key, name, path, members: [] });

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

  it('沒有輸入時不列任何結果，結果有上限', () => {
    expect(findClasses(report, '  ')).toEqual([]);
    expect(findClasses(report, 'r', 2)).toHaveLength(2);
  });
});
