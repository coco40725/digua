import { describe, expect, it } from 'vitest';
import { mapNotesToCards, type Note } from './note-cards';
import type { ImpactReport } from './report-model';

const report = { graph: { nodes: [], edges: [], truncated: false } } as unknown as ImpactReport;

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
