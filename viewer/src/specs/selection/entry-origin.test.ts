import { describe, expect, it } from 'vitest';
import { describeEntryOrigin } from '../../view-data/entry-origin';
import { createViewData } from '../../test/view-data-fixtures';
import type { SystemProject } from '../../view-data/architecture';

const entrypoints = [
  { id: 'job:Cleanup', kind: 'job', label: 'Cleanup', class: 'cs:Shop.Cleanup', member: 'ExecuteAsync', registration: { path: 'backend/Shop.Api/Startup.cs', line: 20 } },
  { id: 'job:Audit', kind: 'job', label: 'Audit', class: 'cs:Shop.Audit', member: 'ExecuteAsync' },
  { id: 'graphql:Mutation.save', kind: 'graphql', label: 'Mutation.save', class: 'cs:Shop.Mutation', member: 'Save' },
  { id: 'graphql:Mutation.correct', kind: 'graphql', label: 'Mutation.correct', class: 'cs:Shop.Mutation', member: 'Correct' },
];
const report = createViewData({ architecture: { map: { projects: [] as SystemProject[], links: [], entrypoints }, groups: [] } } as never);

describe('功能：選取和上下游', () => {
  describe('規則：程式一啟動就會跑的服務，寫出在哪裡註冊', () => {
    it('寫出註冊的那一行，找不到註冊的只寫程式啟動時執行', () => {
      expect(describeEntryOrigin(report, 'cs:Shop.Cleanup')).toBe('背景服務，在 Startup.cs:20 註冊，程式啟動時執行，所以沒有上游');
      expect(describeEntryOrigin(report, 'cs:Shop.Audit')).toBe('背景服務，程式啟動時執行，所以沒有上游');
    });

    it('選了方法只看那個方法的入口，選整個類別就寫有幾個', () => {
      expect(describeEntryOrigin(report, 'cs:Shop.Mutation', 'Save')).toBe('入口 Mutation.save，由外部請求呼叫，所以沒有上游');
      expect(describeEntryOrigin(report, 'cs:Shop.Mutation')).toBe('有 2 個入口，由外部觸發，所以沒有上游');
    });

    it('不是入口就不寫', () => {
      expect(describeEntryOrigin(report, 'cs:Shop.Repository')).toBeUndefined();
    });
  });
});
