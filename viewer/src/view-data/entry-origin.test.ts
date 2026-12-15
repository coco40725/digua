import { describe, expect, it } from 'vitest';
import { describeEntryOrigin } from './entry-origin';
import { createViewData } from '../test/view-data-fixtures';
import type { SystemProject } from './architecture';

const entrypoints = [
  { id: 'job:Cleanup', kind: 'job', label: 'Cleanup', class: 'cs:Shop.Cleanup', member: 'ExecuteAsync', registration: { path: 'backend/Shop.Api/Startup.cs', line: 20 } },
  { id: 'job:Audit', kind: 'job', label: 'Audit', class: 'cs:Shop.Audit', member: 'ExecuteAsync' },
  { id: 'graphql:Mutation.save', kind: 'graphql', label: 'Mutation.save', class: 'cs:Shop.Mutation', member: 'Save' },
  { id: 'graphql:Mutation.correct', kind: 'graphql', label: 'Mutation.correct', class: 'cs:Shop.Mutation', member: 'Correct' },
];
const report = createViewData({ architecture: { map: { projects: [] as SystemProject[], links: [], entrypoints }, groups: [] } } as never);

describe('沒有上游的入口寫出它為什麼是起點', () => {
  it('背景服務寫出註冊它的那一行，沒註冊的只說程式啟動時執行', () => {
    expect(describeEntryOrigin(report, 'cs:Shop.Cleanup')).toBe('背景服務，在 Startup.cs:20 註冊，程式啟動時執行，所以沒有上游');
    expect(describeEntryOrigin(report, 'cs:Shop.Audit')).toBe('背景服務，程式啟動時執行，所以沒有上游');
  });

  it('選了成員就只看那個成員的入口，整個類別有好幾個入口時寫個數', () => {
    expect(describeEntryOrigin(report, 'cs:Shop.Mutation', 'Save')).toBe('入口 Mutation.save，由外部請求呼叫，所以沒有上游');
    expect(describeEntryOrigin(report, 'cs:Shop.Mutation')).toBe('有 2 個入口，由外部觸發，所以沒有上游');
  });

  it('不是入口的類別沒有說明', () => {
    expect(describeEntryOrigin(report, 'cs:Shop.Repository')).toBeUndefined();
  });
});
