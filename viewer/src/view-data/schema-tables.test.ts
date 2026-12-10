import { describe, expect, it } from 'vitest';
import type { SchemaTable } from './details';
import { findSchemaTable } from './schema-tables';

const buildTable = (name: string): SchemaTable => ({ name, source: 'migration', source_path: 'db/V1__init.sql', columns: [], indexes: [], foreign_keys: [] });

describe('用 SQL 裡的表名找資料表結構', () => {
  it('SQL 寫了 schema 前綴、結構沒寫時，對得到同一張表', () => {
    expect(findSchemaTable([buildTable('campaign')], 'adexchange.campaign')?.name).toBe('campaign');
  });

  it('兩邊都有前綴但不同 schema 時，不算同一張表', () => {
    expect(findSchemaTable([buildTable('billing.campaign')], 'adexchange.campaign')).toBeUndefined();
  });

  it('沒有前綴的名字對到兩張表時不猜，名字完全相同的優先', () => {
    const tables = [buildTable('adexchange.campaign'), buildTable('report.campaign')];

    expect(findSchemaTable(tables, 'campaign')).toBeUndefined();
    expect(findSchemaTable([...tables, buildTable('campaign')], 'campaign')?.name).toBe('campaign');
  });
});
