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

  it('目標在下一排：橫的那段走在目標那一排上方的空隙，不穿過同一排的其他卡片', () => {
    const route = routeBetween({ x: 0, y: 0 }, { x: 900, y: 400 });
    const horizontalYs = route.slice(1).filter((point, index) => point.y === route[index]?.y).map((point) => point.y);
    const last = readLastStep(route);

    expect(horizontalYs.filter((laneY) => laneY !== 50 && laneY !== 450)).toEqual([400 - 16]);
    expect(last.end?.x).toBe(900);
    expect(last.comesFromLeft).toBe(true);
  });

  it('目標在上一排：橫的那段走在目標那一排下方的空隙', () => {
    const route = routeBetween({ x: 900, y: 400 }, { x: 0, y: 0 });
    const horizontalYs = route.slice(1).filter((point, index) => point.y === route[index]?.y).map((point) => point.y);

    expect(horizontalYs).toContain(100 + 16);
    expect(readLastStep(route).end?.x).toBe(300);
    expect(readLastStep(route).comesFromRight).toBe(true);
  });
});
