import { describe, expect, it } from 'vitest';
import type { ViewData } from '../view-data/view-data';
import { EXTERNAL_KIND_LABELS } from './symbol-details';
import { buildDatabaseCards, buildExternalCards, describeTableTag, findDatabaseCardId } from './system-cards';

describe('外部服務的種類', () => {
  it('Elasticsearch／OpenSearch 是「搜尋索引」，跟資料表一起放資料庫區；細節面板仍叫「搜尋」', () => {
    const report = { external_calls: [{ from: 'cs:Shop.Search#Find', service: 'opensearch', kind: 'search', target: 'Search orders', heuristic: false }] } as unknown as ViewData;
    const [card] = buildExternalCards(report);

    expect(card?.tag).toBe('搜尋索引');
    expect(card?.kind).toBe('external');
    expect(card?.region).toBe('database');
    expect(card?.detail).toBe('讀取');
    expect(EXTERNAL_KIND_LABELS.search).toBe('搜尋');
  });
});

describe('資料庫卡', () => {
  const reportWith = (databases: { kind: string; tables: { name: string; operations: string[] }[] }[], tableDatabases: Record<string, string> = {}) =>
    ({ architecture: { map: { projects: [], links: [] }, databases }, table_databases: tableDatabases }) as unknown as ViewData;
  const describeCards = (report: ViewData) => buildDatabaseCards(report).map((card) => `${card.id} ${card.title}: ${card.members.map((row) => row.label).join(',')}`);

  it('一種資料庫一張卡，標題寫種類，照 ViewData 排好的順序', () => {
    const report = reportWith([
      { kind: 'mysql', tables: [{ name: 'form_instance', operations: [] }] },
      { kind: 'sql-server', tables: [{ name: 'dbo.V02', operations: ['SELECT'] }] },
    ], { form_instance: 'mysql', 'dbo.V02': 'sql-server' });

    expect(describeCards(report)).toEqual(['database:mysql MySQL: form_instance', 'database:sql-server SQL Server: dbo.V02']);
    expect(findDatabaseCardId(report, 'dbo.V02')).toBe('database:sql-server');
  });

  it('認不出種類的表放在「種類不明」，不重複寫「資料庫」', () => {
    expect(describeCards(reportWith([{ kind: 'unknown', tables: [{ name: 'orders', operations: [] }, { name: 'items', operations: [] }] }]))).toEqual(['database:unknown 種類不明: orders,items']);
    expect(findDatabaseCardId(reportWith([]), 'orders')).toBe('database:unknown');
  });

  it('表的操作寫在列上，有寫入就是寫入色，沒操作就是灰的', () => {
    const [card] = buildDatabaseCards(reportWith([{ kind: 'mysql', tables: [{ name: 'form_instance', operations: ['SELECT', 'INSERT', 'DELETE'] }, { name: 'log', operations: [] }] }]));

    expect(card?.members.map((row) => [row.note, row.tone])).toEqual([['SELECT／INSERT／DELETE', 'write'], ['', 'outside']]);
    expect(card?.changed).toBe(true);
  });
});

describe('資料表卡的標籤', () => {
  it('寫出資料表在哪種資料庫；認不出就只寫資料表', () => {
    const report = { table_databases: { form_instance: 'mysql', 'dbo.V02': 'sql-server' } } as unknown as ViewData;

    expect(describeTableTag(report, 'form_instance')).toBe('MySQL 資料表');
    expect(describeTableTag(report, 'dbo.V02')).toBe('SQL Server 資料表');
    expect(describeTableTag(report, 'information_schema.USER_PRIVILEGES')).toBe('資料表');
  });
});
