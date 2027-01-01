import { describe, expect, it } from 'vitest';
import type { SchemaTable } from '../../view-data/details';
import { createViewData } from '../../test/view-data-fixtures';
import { buildSchemaCanvas } from '../../layout/schema-canvas';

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

const versioned = [
  table('forms', { columns: [column('id', false, true), column('flow_id'), column('fields_id'), column('name')] }),
  table('entries', {
    columns: [column('id', false, true), column('form_id'), column('flow_id'), column('fields_id', true)],
    foreign_keys: [
      { columns: ['form_id'], table: 'forms', references: ['id'] },
      { columns: ['form_id', 'flow_id'], table: 'forms', references: ['id', 'flow_id'] },
      { columns: ['form_id', 'fields_id'], table: 'forms', references: ['id', 'fields_id'] },
    ],
  }),
];

describe('功能：資料庫關聯圖', () => {
  describe('規則：選一張表，左邊是它參照的，右邊是參照它的', () => {
    it('選中的表在中間', () => {
      const left = findCard('customers')?.x ?? 0;
      const middle = findCard('orders')?.x ?? 0;

      expect(left).toBeLessThan(middle);
      expect(['order_items', 'order_notes', 'order_invoices', 'order_profiles'].every((name) => (findCard(name)?.x ?? 0) > middle)).toBe(true);
    });

    it('鄰居表之間的外鍵不畫', () => {
      expect(findCard('item_tags')).toBeUndefined();
      expect(canvas.edges.every((edge) => edge.source === 'table:orders' || edge.target === 'table:orders')).toBe(true);
    });
  });

  describe('規則：線的兩端寫出幾筆對幾筆', () => {
    it('外鍵不可為空，被參照的寫剛好一筆，另一端零到多筆', () => {
      expect(findEdge('order_items')?.ends).toMatchObject({ source: 'one', target: 'zero-or-many' });
    });

    it('外鍵可以是空的，被參照那端寫零或一筆', () => {
      expect(findEdge('order_notes')?.ends).toMatchObject({ source: 'zero-or-one', target: 'zero-or-many' });
    });

    it('外鍵唯一或就是主鍵，有外鍵那端寫零或一筆', () => {
      expect(findEdge('order_invoices')?.ends).toMatchObject({ source: 'one', target: 'zero-or-one' });
      expect(findEdge('order_profiles')?.ends).toMatchObject({ source: 'one', target: 'zero-or-one' });
    });

    it('同一欄接出去的線筆數不同，分成兩條各寫各的', () => {
      const required = ['order_invoices', 'order_items', 'order_profiles'].map((name) => findEdge(name)?.ends);
      const optional = findEdge('order_notes')?.ends;

      expect(new Set(required.map((ends) => ends?.sourceShift)).size).toBe(1);
      expect(new Set(required.map((ends) => ends?.laneX)).size).toBe(1);
      expect(optional?.sourceShift).not.toBe(required[0]?.sourceShift);
      expect(optional?.laneX).not.toBe(required[0]?.laneX);
      expect(required.filter((ends) => ends?.sourceLabelled === true)).toHaveLength(1);
      expect(optional?.sourceLabelled).toBe(true);
    });
  });

  describe('規則：每條外鍵一直看得到，自己一條線', () => {
    it('不用點選就畫著', () => {
      expect(canvas.edges.every((edge) => edge.affected === true)).toBe(true);
    });

    it('不同欄出來的線不疊在一起', () => {
      const incoming = canvas.edges.filter((edge) => edge.target === 'table:orders');
      const lanes = incoming.map((edge) => edge.ends?.laneX);

      expect(lanes.every((laneX) => laneX !== undefined)).toBe(true);
      expect(new Set(lanes).size).toBe(new Set(incoming.map((edge) => edge.sourceHandle)).size);
    });

    it.each(['entries', 'forms'])('選中 %s：每條外鍵的起點、終點、通道都不一樣，而且卡片上真的有那一列', (focus) => {
      const drawn = buildSchemaCanvas(createViewData({ schema: versioned }), focus);
      const rowIds = new Set(drawn.cards.flatMap((card) => card.members.map((row) => row.id)));
      const handles = drawn.edges.flatMap((edge) => [edge.sourceHandle, edge.targetHandle]);

      expect(drawn.edges).toHaveLength(3);
      expect(new Set(handles).size).toBe(6);
      expect(new Set(drawn.edges.map((edge) => edge.ends?.laneX)).size).toBe(3);
      expect(handles.every((handle) => rowIds.has(handle.slice(handle.indexOf(':') + 1)))).toBe(true);
    });
  });

  describe('規則：選中的表列出全部欄位，鄰居表只列主鍵和關聯用到的', () => {
    it('鄰居表其他欄位寫「另外 2 欄」', () => {
      expect(findCard('orders')?.members.map((row) => row.label)).toEqual(['id', 'customer_id', 'total']);
      expect(findCard('order_items')?.members.map((row) => row.label)).toEqual(['id', 'order_id']);
      expect(findCard('order_items')?.footer).toEqual(['另外 2 欄沒有參與這些關聯']);
      expect(findCard('order_notes')?.footer).toEqual([]);
    });

    it('兩欄以上組成的外鍵自己一列，寫出是哪幾欄', () => {
      const drawn = buildSchemaCanvas(createViewData({ schema: versioned }), 'entries');
      const forms = drawn.cards.find((card) => card.id === 'table:forms');
      const entries = drawn.cards.find((card) => card.id === 'table:entries');

      expect(forms?.members.map((row) => row.label)).toEqual(['id', 'id + flow_id', 'id + fields_id']);
      expect(forms?.footer).toEqual(['另外 1 欄沒有參與這些關聯']);
      expect(entries?.members.map((row) => [row.label, row.note]).slice(-3)).toEqual([
        ['fields_id', 'bigint'],
        ['form_id + flow_id', '複合外鍵 → forms'],
        ['form_id + fields_id', '複合外鍵 → forms'],
      ]);
    });
  });
});
