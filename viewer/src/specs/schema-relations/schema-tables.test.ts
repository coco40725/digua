import { describe, expect, it } from 'vitest';
import type { SchemaTable } from '../../view-data/details';
import { findSchemaTable } from '../../view-data/schema-tables';

const buildTable = (name: string): SchemaTable => ({ name, source: 'migration', source_path: 'db/V1__init.sql', columns: [], indexes: [], foreign_keys: [] });

describe('功能：資料庫關聯圖', () => {
  describe('規則：SQL 和表結構的 schema 寫法不同，也對得到同一張表', () => {
    it('SQL 寫 `shop.orders`、結構只寫 `orders`，算同一張', () => {
      expect(findSchemaTable([buildTable('campaign')], 'adexchange.campaign')?.name).toBe('campaign');
    });

    it('兩邊 schema 不同，不算同一張', () => {
      expect(findSchemaTable([buildTable('billing.campaign')], 'adexchange.campaign')).toBeUndefined();
    });

    it('對到兩張表時不猜，名字完全一樣的優先', () => {
      const tables = [buildTable('adexchange.campaign'), buildTable('report.campaign')];

      expect(findSchemaTable(tables, 'campaign')).toBeUndefined();
      expect(findSchemaTable([...tables, buildTable('campaign')], 'campaign')?.name).toBe('campaign');
    });
  });
});
