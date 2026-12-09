import { describe, expect, it } from 'vitest';
import type { ImpactReport } from './report-model';
import { EXTERNAL_KIND_LABELS } from './symbol-details';
import { buildDatabaseCards, buildExternalCards, describeTableTag, findDatabaseCardId } from './system-cards';

describe('外部服務的種類', () => {
  it('Elasticsearch／OpenSearch 是「搜尋索引」，跟資料表一起放資料庫區；細節面板仍叫「搜尋」', () => {
    const report = { external_calls: [{ from: 'cs:Shop.Search#Find', service: 'opensearch', kind: 'search', target: 'Search orders', heuristic: false }] } as unknown as ImpactReport;
    const [card] = buildExternalCards(report);

    expect(card?.tag).toBe('搜尋索引');
    expect(card?.kind).toBe('external');
    expect(card?.region).toBe('database');
    expect(card?.detail).toBe('讀取');
    expect(EXTERNAL_KIND_LABELS.search).toBe('搜尋');
  });
});

describe('資料庫卡', () => {
  const reportWith = (names: string[], tableDatabases: Record<string, string> = {}, kinds?: string[]) =>
    ({ schema: names.map((name) => ({ name })), table_databases: tableDatabases, database_kinds: kinds }) as unknown as ImpactReport;
  const describeCards = (report: ImpactReport) => buildDatabaseCards(report).map((card) => `${card.id} ${card.title}: ${card.members.map((row) => row.label).join(',')}`);

  it('一種資料庫一張卡，標題寫種類，不是把每張表或 schema 列出來', () => {
    expect(describeCards(reportWith(['dbo.orders', 'audit.log'], { 'dbo.orders': 'mysql', 'audit.log': 'mysql' }, ['mysql']))).toEqual(['database:mysql MySQL: dbo.orders,audit.log']);
  });

  it('不同資料庫的表分到不同卡，EF Core 的資料庫排前面', () => {
    const report = { ...reportWith(['form_instance'], { form_instance: 'mysql', 'dbo.V02': 'sql-server' }, ['mysql']), system_map: { projects: [{ modules: [{ classes: [{ uses: [{ target: 'table:dbo.V02', kind: 'reads' }] }] }] }] } } as unknown as ImpactReport;

    expect(describeCards(report)).toEqual(['database:mysql MySQL: form_instance', 'database:sql-server SQL Server: dbo.V02']);
    expect(findDatabaseCardId(report, 'dbo.V02')).toBe('database:sql-server');
  });

  it('認不出種類的表放在「種類不明」，不重複寫「資料庫」', () => {
    expect(describeCards(reportWith(['orders', 'items']))).toEqual(['database:unknown 種類不明: orders,items']);
  });
});

describe('資料表卡的標籤', () => {
  it('寫出資料表在哪種資料庫；認不出就只寫資料表', () => {
    const report = { table_databases: { form_instance: 'mysql', 'dbo.V02': 'sql-server' } } as unknown as ImpactReport;

    expect(describeTableTag(report, 'form_instance')).toBe('MySQL 資料表');
    expect(describeTableTag(report, 'dbo.V02')).toBe('SQL Server 資料表');
    expect(describeTableTag(report, 'information_schema.USER_PRIVILEGES')).toBe('資料表');
  });
});

describe('系統架構的資料表寫整個程式碼對它的操作', () => {
  it('不只這次 MR 碰到的讀取，程式碼裡其他地方的寫入也列出來', () => {
    const report = {
      schema: [{ name: 'form_instance' }], database_kinds: ['mysql'],
      tables: [{ table: 'form_instance', operations: ['SELECT'] }],
      column_access: [{ table: 'form_instance', operation: 'INSERT', columns: [] }, { table: 'form_instance', operation: 'DELETE', columns: [] }],
    } as unknown as ImpactReport;
    const row = buildDatabaseCards(report)[0]?.members[0];

    expect(row?.note).toBe('SELECT／INSERT／DELETE');
    expect(row?.tone).toBe('write');
  });
});
