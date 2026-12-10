import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { buildBusRoute, buildDirectRoute } from './row-routes';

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

describe('整張卡片的合併線（匯流）跨排時也走空隙', () => {
  it('目標在下一排：橫的那段在目標那一排上方，不在目標那一列的高度', () => {
    const cardsById = new Map([['a', buildCard('a', { x: 0, y: 0 })], ['b', buildCard('b', { x: 900, y: 400 })]]);
    const route = buildBusRoute(edge, cardsById, 'source') ?? [];
    const horizontalYs = route.slice(1).filter((point, index) => point.y === route[index]?.y).map((point) => point.y);

    expect(horizontalYs).toContain(400 - 16);
    expect(horizontalYs.filter((laneY) => laneY !== 50 && laneY !== 400 - 16 && laneY !== 450)).toEqual([]);
  });
});

describe('跨排的線會避開路上的其他卡片', () => {
  it('目標那排上方的空隙被隔壁欄的卡片佔住時，改走另一條空著的路', () => {
    const blocker = { x: 500, y: 360, width: 300, height: 60 };
    const cardsById = new Map([
      ['a', buildCard('a', { x: 0, y: 0 })],
      ['b', buildCard('b', { x: 900, y: 400 })],
      ['c', { ...buildCard('c', { x: blocker.x, y: blocker.y }), height: blocker.height }],
    ]);
    const route = buildDirectRoute(edge, cardsById) ?? [];
    const touchesBlocker = route.slice(1).some((point, index) => {
      const previous = route[index] ?? point;
      const left = Math.min(previous.x, point.x);
      const right = Math.max(previous.x, point.x);
      const top = Math.min(previous.y, point.y);
      const bottom = Math.max(previous.y, point.y);

      return right > blocker.x && left < blocker.x + blocker.width && bottom > blocker.y && top < blocker.y + blocker.height;
    });

    expect(route.length).toBeGreaterThan(0);
    expect(touchesBlocker).toBe(false);
  });
});

describe('同一排的線不穿過中間的卡片', () => {
  it('來源和目標中間隔著一張卡時，從這排上方或下方繞過去', () => {
    const middle = { x: 400, y: 0, width: 300, height: 100 };
    const cardsById = new Map([
      ['a', buildCard('a', { x: 0, y: 0 })],
      ['b', buildCard('b', { x: 800, y: 0 })],
      ['c', buildCard('c', { x: middle.x, y: middle.y })],
    ]);
    const route = buildDirectRoute(edge, cardsById) ?? [];
    const crossesMiddle = route.slice(1).some((point, index) => {
      const previous = route[index] ?? point;

      return Math.max(previous.x, point.x) > middle.x && Math.min(previous.x, point.x) < middle.x + middle.width
        && Math.max(previous.y, point.y) > middle.y && Math.min(previous.y, point.y) < middle.y + middle.height;
    });

    expect(crossesMiddle).toBe(false);
    expect(readLastStep(route).end?.x).toBe(800);
  });
});

describe('上下疊在同一欄的卡片用旁邊的短括號接', () => {
  it('從來源右側出去往下，從目標右側進去，不橫越卡片', () => {
    const route = routeBetween({ x: 0, y: 0 }, { x: 0, y: 200 });
    const last = readLastStep(route);

    expect(route).toHaveLength(4);
    expect(route.every((point) => point.x >= 300)).toBe(true);
    expect(last.end?.x).toBe(300);
    expect(last.comesFromRight).toBe(true);
  });
});

describe('只擦到一點邊的兩張卡不算上下疊著', () => {
  it('左右只重疊一小段時，走空隙從目標左側進去，不繞到右邊的括號', () => {
    const last = readLastStep(routeBetween({ x: 0, y: 0 }, { x: 290, y: 300 }));

    expect(last.end?.x).toBe(290);
    expect(last.comesFromLeft).toBe(true);
  });
});

describe('主幹的轉彎點落在兩張卡之間', () => {
  it('兩張卡只隔 30px 時，在中間轉彎，最後一段從左邊接進目標，不會折回去讓箭頭朝反方向', () => {
    const cardsById = new Map([['a', buildCard('a', { x: 0, y: 0 })], ['b', buildCard('b', { x: 330, y: 40 })]]);

    for (const busSide of ['source', 'target'] as const) {
      const route = buildBusRoute(edge, cardsById, busSide) ?? [];

      expect(readLastStep(route).comesFromLeft).toBe(true);
      expect(route.every((point) => point.x >= 300 && point.x <= 330)).toBe(true);
    }
  });
});
