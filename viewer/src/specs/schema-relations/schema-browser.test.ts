import { describe, expect, it } from 'vitest';
import type { ViewData } from '../../view-data/view-data';
import { buildSchemaSummaries, filterSchemaSummaries } from '../../filter/schema-browser';
import { buildSchemaHierarchy } from '../../filter/schema-hierarchy';

const report = {
  schema: [
    {
      name: 'orders',
      source: 'ef-core',
      source_path: 'Db.cs',
      columns: [
        { name: 'id', type: 'bigint', nullable: false, primary_key: true },
        { name: 'customer_id', type: 'bigint', nullable: false, primary_key: false },
      ],
      indexes: [],
      foreign_keys: [{ columns: ['customer_id'], table: 'customers', references: ['id'] }],
    },
    {
      name: 'customers',
      source: 'ef-core',
      source_path: 'Db.cs',
      columns: [
        { name: 'id', type: 'bigint', nullable: false, primary_key: true },
        { name: 'created_by', type: 'varchar', nullable: false, primary_key: false },
      ],
      indexes: [],
      foreign_keys: [],
    },
    {
      name: 'audit_log',
      source: 'ef-core',
      source_path: 'Db.cs',
      columns: [{ name: 'message', type: 'text', nullable: true, primary_key: false }],
      indexes: [],
      foreign_keys: [],
    },
  ],
  architecture: {
    map: {
      projects: [{
        name: 'Shop',
        path: 'Shop.csproj',
        region: 'backend',
        modules: [{
          name: 'Shop.Orders',
          classes: [{
            key: 'cs:Shop.OrderRepo',
            name: 'OrderRepo',
            path: 'OrderRepo.cs',
            members: ['Save'],
            uses: [
              { target: 'table:orders', kind: 'writes' },
              { target: 'table:orders', kind: 'reads' },
            ],
          }],
        }],
      }],
    },
  },
  column_access: [{ from: 'm1', table: 'orders', operation: 'INSERT', columns: ['customer_id'], sql: 'INSERT INTO orders ...' }],
} as unknown as ViewData;

describe('功能：資料庫關聯圖', () => {
  describe('規則：可以用表名或欄位名找表', () => {
    it('欄位對到時，寫出是哪些欄位', () => {
      const summaries = buildSchemaSummaries(report);
      const byColumn = filterSchemaSummaries(summaries, 'all', 'created_by');

      expect(byColumn.map((entry) => [entry.name, entry.matchedColumns])).toEqual([['customers', ['created_by']]]);
    });
  });

  describe('規則：清單寫出每張表的外鍵和讀寫它的類別，有關聯的排前面', () => {
    it('參照誰、被誰參照、誰讀寫，都列得出來', () => {
      const summaries = buildSchemaSummaries(report);

      expect(summaries.map((entry) => entry.name)).toEqual(['orders', 'customers', 'audit_log']);
      expect(summaries[0]?.callers).toEqual([{ classKey: 'cs:Shop.OrderRepo', name: 'OrderRepo', reads: true, writes: true }]);
      expect(summaries[1]?.incomingFks).toEqual([{ table: 'orders', columns: ['customer_id'], references: ['id'] }]);
      expect(summaries[0]?.writtenColumns.has('customer_id')).toBe(true);
    });
  });

  describe('規則：可以只看程式有用到的表', () => {
    it('沒用到的不列，其餘照 schema 分組', () => {
      const summaries = buildSchemaSummaries(report);
      const used = filterSchemaSummaries(summaries, 'used', '');
      const multiSchema = buildSchemaHierarchy([
        ...summaries.map((entry) => ({ ...entry, name: `adexchange.${entry.name}` })),
        { ...summaries[0]!, name: 'dsp_report.daily_stats' },
      ]);

      expect(used.map((entry) => entry.name)).toEqual(['orders']);
      expect(multiSchema.map((group) => [group.label, group.total])).toEqual([['adexchange', 3], ['dsp_report', 1]]);
    });
  });
});
