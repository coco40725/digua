import { describe, expect, it } from 'vitest';
import type { EdgeModel, RelationEnd } from '../../view-data/card-model';
import { collectRelationRows, listHoveredRelations } from '../../filter/relation-hover';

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

describe('功能：資料庫關聯圖', () => {
  describe('規則：滑過一條線或一個欄位，只亮有關的線和欄位', () => {
    it('滑過一條線，只亮這條和兩端欄位', () => {
      expect(listIds({ kind: 'line', edgeId: 'items' })).toEqual(['items']);
      expect([...collectRelationRows(listHoveredRelations(edges, { kind: 'line', edgeId: 'items' }))]).toEqual(['col:orders.id', 'col:items.order_id']);
    });

    it('滑到共用的那一段，共用的線都亮', () => {
      expect(listIds({ kind: 'trunk', edgeId: 'items' })).toEqual(['items', 'audits']);
      expect(listIds({ kind: 'trunk', edgeId: 'notes' })).toEqual(['notes']);
    });

    it('滑過欄位，接到這一欄的線都亮', () => {
      expect(listIds({ kind: 'row', rowId: 'col:orders.id' })).toEqual(['items', 'audits', 'notes']);
      expect(listIds({ kind: 'row', rowId: 'col:notes.order_id' })).toEqual(['notes']);
    });

    it('滑到沒有關聯的欄位，什麼都不亮', () => {
      expect(listIds(undefined)).toEqual([]);
      expect(listIds({ kind: 'row', rowId: 'col:orders.total' })).toEqual([]);
    });
  });
});
