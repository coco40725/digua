import { describe, expect, it } from 'vitest';
import { countUnreadNotes, listCardNotes, mapNotesToCards, type Note } from './note-cards';
import { createViewData } from '../test/view-data-fixtures';

const report = createViewData({
  nodes: [{ id: 'cs:Api:M:Shop.OrderService.Load(System.Int32)', name: 'OrderService.Load', member: 'Load', card: 'cs:Shop.OrderService', layer: 'backend' }],
  cards: [{ key: 'cs:Shop.OrderService', kind: 'class', title: 'OrderService', region: 'backend' }],
});

function buildNote(id: string, target: Note['target']): Note {
  return { id, target, text: '說明', author: 'agent', created_at: '2026-12-08T10:00:00Z' };
}

describe('筆記放到哪張卡片', () => {
  it('方法的筆記放到它所在的類別卡', () => {
    const placement = mapNotesToCards([buildNote('n1', { symbol: 'cs:Api:M:Shop.OrderService.Load(System.Int32)' })], report);

    expect([...placement.byCard.keys()]).toEqual(['cs:Shop.OrderService']);
  });

  it('資料表的筆記放到資料表卡', () => {
    const placement = mapNotesToCards([buildNote('n1', { table: 'orders' })], report);

    expect(placement.byCard.get('table:orders')?.map((note) => note.id)).toEqual(['n1']);
  });

  it('route 的筆記放到頁面或 API，不放到卡片', () => {
    const placement = mapNotesToCards([buildNote('n1', { route: 'PUT /orders/{id}' })], report);

    expect(placement.byCard.size).toBe(0);
    expect(placement.byRoute.get('PUT /orders/{id}')?.map((note) => note.id)).toEqual(['n1']);
  });

  it('同一張卡的筆記依時間排', () => {
    const later = { ...buildNote('n2', { card: 'cs:Shop.OrderService' }), created_at: '2026-12-08T11:00:00Z' };
    const placement = mapNotesToCards([later, buildNote('n1', { card: 'cs:Shop.OrderService' })], report);

    expect(placement.byCard.get('cs:Shop.OrderService')?.map((note) => note.id)).toEqual(['n1', 'n2']);
  });
});

describe('卡片上的筆記數與未讀數', () => {
  const method = buildNote('n1', { symbol: 'cs:Api:M:Shop.OrderService.Load(System.Int32)' });
  const table = buildNote('n2', { table: 'orders' });

  it('架構圖的類別卡（class: 開頭）也拿得到同一個類別的筆記', () => {
    const placement = mapNotesToCards([method], report);

    expect(listCardNotes(placement, 'class:cs:Shop.OrderService', []).map((note) => note.id)).toEqual(['n1']);
  });

  it('卡片裡的某一列是筆記的目標時也算進這張卡，同一則只算一次', () => {
    const placement = mapNotesToCards([table, method], report);
    const rowIds = ['table:orders', 'cs:Api:M:Shop.OrderService.Load(System.Int32)'];

    expect(listCardNotes(placement, 'database:mysql', rowIds).map((note) => note.id)).toEqual(['n1', 'n2']);
    expect(listCardNotes(placement, 'cs:Shop.OrderService', rowIds).map((note) => note.id)).toEqual(['n1', 'n2']);
  });

  it('看過的筆記不算未讀', () => {
    expect(countUnreadNotes([method, table], new Set(['n1']))).toBe(1);
  });
});
