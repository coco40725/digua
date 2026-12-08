import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from './card-model';
import { buildDirectRoute } from './row-routes';

function buildCard(id: string, box: { x: number; y: number }): CardModel {
  return { id, kind: 'class', members: [], width: 300, height: 100, ...box } as unknown as CardModel;
}

const edge = { id: 'e', source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in', kind: 'calls' } as EdgeModel;

function routeBetween(source: { x: number; y: number }, target: { x: number; y: number }) {
  const cardsById = new Map([['a', buildCard('a', source)], ['b', buildCard('b', target)]]);

  return buildDirectRoute(edge, cardsById) ?? [];
}

function readLastStep(route: readonly { x: number; y: number }[]) {
  const end = route.at(-1);
  const before = route.at(-2);

  return { end, comesFromRight: (before?.x ?? 0) > (end?.x ?? 0), comesFromLeft: (before?.x ?? 0) < (end?.x ?? 0) };
}

describe('沒有 ELK 路線時，直線的箭頭要落在目標卡片外面', () => {
  it('目標在右邊：從來源右側出，接到目標左側', () => {
    const last = readLastStep(routeBetween({ x: 0, y: 0 }, { x: 500, y: 0 }));

    expect(last.end?.x).toBe(500);
    expect(last.comesFromLeft).toBe(true);
  });

  it('目標在左邊：從來源左側出，接到目標右側', () => {
    const last = readLastStep(routeBetween({ x: 500, y: 0 }, { x: 0, y: 0 }));

    expect(last.end?.x).toBe(300);
    expect(last.comesFromRight).toBe(true);
  });

  it('上下疊著：從兩張卡的右側繞過去，箭頭從右邊指進目標', () => {
    const route = routeBetween({ x: 0, y: 0 }, { x: 40, y: 300 });
    const last = readLastStep(route);

    expect(route[0]?.x).toBe(300);
    expect(last.end?.x).toBe(340);
    expect(last.comesFromRight).toBe(true);
  });
});
