import { describe, expect, it } from 'vitest';
import { describeTableTag } from '../../view-data/table-databases';
import type { ViewData } from '../../view-data/view-data';

describe('功能：資料庫關聯圖', () => {
  describe('規則：資料表寫出在哪種資料庫', () => {
    it('寫「MySQL 資料表」，認不出來只寫「資料表」', () => {
      const report = { table_databases: { form_instance: 'mysql', 'dbo.V02': 'sql-server' } } as unknown as ViewData;

      expect(describeTableTag(report, 'form_instance')).toBe('MySQL 資料表');
      expect(describeTableTag(report, 'dbo.V02')).toBe('SQL Server 資料表');
      expect(describeTableTag(report, 'information_schema.USER_PRIVILEGES')).toBe('資料表');
    });
  });
});
