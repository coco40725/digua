import { describe, expect, it } from 'vitest';
import type { ImpactReport } from './report-model';
import { EXTERNAL_KIND_LABELS } from './symbol-details';
import { buildDatabaseCard, buildExternalCards } from './system-cards';

describe('外部服務的種類', () => {
  it('Elasticsearch／OpenSearch 是「搜尋」：卡片標籤和細節面板都認得', () => {
    const report = { external_calls: [{ from: 'cs:Shop.Search#Find', service: 'opensearch', kind: 'search', target: 'Search orders', heuristic: false }] } as unknown as ImpactReport;
    const [card] = buildExternalCards(report);

    expect(card?.tag).toBe('搜尋');
    expect(card?.kind).toBe('external');
    expect(EXTERNAL_KIND_LABELS.search).toBe('搜尋');
  });
});

describe('資料庫卡的標題', () => {
  const reportWith = (names: string[], kinds?: string[]) => ({ schema: names.map((name) => ({ name })), database_kinds: kinds }) as unknown as ImpactReport;

  it('寫出資料庫種類，不是把每張表或 schema 列出來', () => {
    expect(buildDatabaseCard(reportWith(['dbo.orders', 'audit.log', 'flow_state'], ['mysql'])).title).toBe('MySQL');
    expect(buildDatabaseCard(reportWith(['orders'], ['postgresql', 'sql-server'])).title).toBe('PostgreSQL、SQL Server');
  });

  it('認不出種類時寫「種類不明」，不重複寫「資料庫」', () => {
    expect(buildDatabaseCard(reportWith(['orders', 'items'])).title).toBe('種類不明');
  });
});
