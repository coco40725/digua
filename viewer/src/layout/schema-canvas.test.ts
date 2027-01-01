import { describe, expect, it } from 'vitest';
import type { SchemaTable } from '../view-data/details';
import { createViewData } from '../test/view-data-fixtures';
import { buildSchemaCanvas } from './schema-canvas';

const column = (name: string, nullable = false, primaryKey = false) => ({ name, type: 'bigint', nullable, primary_key: primaryKey });

const table = (name: string, fields: Partial<SchemaTable>): SchemaTable => ({
  name, source: 'migration', source_path: `db/${name}.sql`, columns: [column('id', false, true)], indexes: [], foreign_keys: [], ...fields,
});

const schema = [
  table('customers', { columns: [column('id', false, true), column('name'), column('email')] }),
  table('orders', { columns: [column('id', false, true), column('customer_id'), column('total')], foreign_keys: [{ columns: ['customer_id'], table: 'customers', references: ['id'] }] }),
  table('order_items', { columns: [column('id', false, true), column('order_id'), column('sku'), column('qty')], foreign_keys: [{ columns: ['order_id'], table: 'orders', references: ['id'] }] }),
  table('order_notes', { columns: [column('id', false, true), column('order_id', true)], foreign_keys: [{ columns: ['order_id'], table: 'orders', references: ['id'] }] }),
  table('order_invoices', {
    columns: [column('id', false, true), column('order_id')],
    indexes: [{ name: 'ux_order', columns: ['order_id'], unique: true }],
    foreign_keys: [{ columns: ['order_id'], table: 'orders', references: ['id'] }],
  }),
  table('order_profiles', { columns: [column('order_id', false, true)], foreign_keys: [{ columns: ['order_id'], table: 'orders', references: ['id'] }] }),
  table('item_tags', { columns: [column('id', false, true), column('item_id')], foreign_keys: [{ columns: ['item_id'], table: 'order_items', references: ['id'] }] }),
];

const canvas = buildSchemaCanvas(createViewData({ schema }), 'orders');

describe('不是規則：計算細節', () => {
  it('只有一種值的起點不錯開', () => {
    expect(canvas.edges.find((edge) => edge.source === 'table:customers')?.ends).toMatchObject({ sourceShift: 0, sourceLabelled: true });
  });

  it('沒有選中的表就不畫', () => {
    expect(buildSchemaCanvas(createViewData({ schema }), undefined).cards).toEqual([]);
  });
});
