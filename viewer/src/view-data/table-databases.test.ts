import { describe, expect, it } from 'vitest';
import { describeTableTag } from './table-databases';
import type { ViewData } from './view-data';

describe('資料表卡的標籤', () => {
  it('寫出資料表在哪種資料庫；認不出就只寫資料表', () => {
    const report = { table_databases: { form_instance: 'mysql', 'dbo.V02': 'sql-server' } } as unknown as ViewData;

    expect(describeTableTag(report, 'form_instance')).toBe('MySQL 資料表');
    expect(describeTableTag(report, 'dbo.V02')).toBe('SQL Server 資料表');
    expect(describeTableTag(report, 'information_schema.USER_PRIVILEGES')).toBe('資料表');
  });
});
