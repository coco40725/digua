import { describe, expect, it } from 'vitest';
import type { EdgeModel, RelationEnd } from '../view-data/card-model';
import { collectRelationRows, listHoveredRelations } from './relation-hover';

const relation = (id: string, sourceRow: string, targetRow: string, source: RelationEnd = 'one'): EdgeModel => ({
  id, source: 'table:orders', target: `table:${id}`, sourceHandle: `out:${sourceRow}`, targetHandle: `in:${targetRow}`,
  kind: 'relation', focused: false, dimmed: false, indirect: false, ends: { source, target: 'zero-or-many' },
});

const edges = [
  relation('items', 'col:orders.id', 'col:items.order_id'),
  relation('audits', 'col:orders.id', 'col:audits.order_id'),
  relation('notes', 'col:orders.id', 'col:notes.order_id', 'zero-or-one'),
];
const listIds = (hover: Parameters<typeof listHoveredRelations>[1]) => listHoveredRelations(edges, hover).map((edge) => edge.id);

describe('滑過關聯圖時亮起哪些線', () => {
  it('滑過線自己的那一段，只亮這一條和它兩端的欄位', () => {
    expect(listIds({ kind: 'line', edgeId: 'items' })).toEqual(['items']);
    expect([...collectRelationRows(listHoveredRelations(edges, { kind: 'line', edgeId: 'items' }))]).toEqual(['col:orders.id', 'col:items.order_id']);
  });

  it('滑過共用的主幹，亮起同一條主幹的線，不亮另一條主幹的', () => {
    expect(listIds({ kind: 'trunk', edgeId: 'items' })).toEqual(['items', 'audits']);
    expect(listIds({ kind: 'trunk', edgeId: 'notes' })).toEqual(['notes']);
  });

  it('滑過欄位，亮起接到這一欄的每一條線', () => {
    expect(listIds({ kind: 'row', rowId: 'col:orders.id' })).toEqual(['items', 'audits', 'notes']);
    expect(listIds({ kind: 'row', rowId: 'col:notes.order_id' })).toEqual(['notes']);
  });

  it('沒有滑過、或滑過沒有關聯的欄位，什麼都不亮', () => {
    expect(listIds(undefined)).toEqual([]);
    expect(listIds({ kind: 'row', rowId: 'col:orders.total' })).toEqual([]);
  });
});
