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
const findEdge = (child: string) => canvas.edges.find((edge) => edge.target === `table:${child}`);
const findCard = (name: string) => canvas.cards.find((card) => card.id === `table:${name}`);

describe('關聯圖的外鍵線兩端標出幾筆對幾筆', () => {
  it('外鍵欄不可為空、也不唯一：被參照的表剛好一筆，有外鍵的表零到多筆', () => {
    expect(findEdge('order_items')?.ends).toMatchObject({ source: 'one', target: 'zero-or-many' });
  });

  it('外鍵欄可以是空的：被參照那一端變成零或一筆', () => {
    expect(findEdge('order_notes')?.ends).toMatchObject({ source: 'zero-or-one', target: 'zero-or-many' });
  });

  it('外鍵欄有唯一索引或就是主鍵：有外鍵的那一端零或一筆', () => {
    expect(findEdge('order_invoices')?.ends).toMatchObject({ source: 'one', target: 'zero-or-one' });
    expect(findEdge('order_profiles')?.ends).toMatchObject({ source: 'one', target: 'zero-or-one' });
  });

  it('好幾條線從同一欄出去、被參照那端的值不一樣時，數字分開寫，不畫會疊在一起的符號', () => {
    const shared = ['order_items', 'order_notes'].map((name) => findEdge(name)?.ends);

    expect(shared.map((ends) => ends?.sourceSlot)).toEqual([0, 1]);
    expect(shared.every((ends) => ends?.mixedSource === true)).toBe(true);
    expect(findEdge('order_invoices')?.ends?.sourceSlot).toBeUndefined();
  });

  it('外鍵線不用點選就一直畫著', () => {
    expect(canvas.edges.every((edge) => edge.affected === true)).toBe(true);
  });
});

describe('關聯圖以選中的表為中心', () => {
  it('參照的表在左邊，選中的表在中間，參照它的表在右邊', () => {
    const left = findCard('customers')?.x ?? 0;
    const middle = findCard('orders')?.x ?? 0;

    expect(left).toBeLessThan(middle);
    expect(['order_items', 'order_notes', 'order_invoices', 'order_profiles'].every((name) => (findCard(name)?.x ?? 0) > middle)).toBe(true);
  });

  it('只畫跟選中的表有關的線，鄰居表之間的外鍵不畫', () => {
    expect(findCard('item_tags')).toBeUndefined();
    expect(canvas.edges.every((edge) => edge.source === 'table:orders' || edge.target === 'table:orders')).toBe(true);
  });

  it('選中的表列出全部欄位；鄰居表只列主鍵和關聯用到的欄位，其他欄位寫成一行數量', () => {
    expect(findCard('orders')?.members.map((row) => row.label)).toEqual(['id', 'customer_id', 'total']);
    expect(findCard('order_items')?.members.map((row) => row.label)).toEqual(['id', 'order_id']);
    expect(findCard('order_items')?.footer).toEqual(['另外 2 欄沒有參與這些關聯']);
    expect(findCard('order_notes')?.footer).toEqual([]);
  });

  it('從不同欄出來的線各走自己的垂直通道，不會疊在一起', () => {
    const incoming = canvas.edges.filter((edge) => edge.target === 'table:orders');
    const lanes = incoming.map((edge) => edge.ends?.laneX);

    expect(lanes.every((laneX) => laneX !== undefined)).toBe(true);
    expect(new Set(lanes).size).toBe(new Set(incoming.map((edge) => edge.sourceHandle)).size);
  });

  it('從同一欄分出去的線共用一條主幹', () => {
    const outgoing = canvas.edges.filter((edge) => edge.source === 'table:orders');

    expect(new Set(outgoing.map((edge) => edge.ends?.laneX)).size).toBe(1);
  });

  it('沒有選中的表就不畫', () => {
    expect(buildSchemaCanvas(createViewData({ schema }), undefined).cards).toEqual([]);
  });
});
