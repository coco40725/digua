import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, type CardModel, type EdgeModel } from '../view-data/card-model';
import { resolveEdgeSides } from './edge-sides';

const placeCard = (id: string, left: number, top: number) => ({ id, x: left, y: top, width: CARD_WIDTH }) as CardModel;
const edge = { id: 'a>b', source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in' } as EdgeModel;
const sidesFor = (target: CardModel) => resolveEdgeSides(edge, new Map([['a', placeCard('a', 0, 0)], ['b', target]]));

describe('resolveEdgeSides', () => {
  it('目標在右邊：右出左進；在左邊下方：下出上進，不從目標右邊進去', () => {
    expect(sidesFor(placeCard('b', CARD_WIDTH + 80, 300))).toEqual({ sourceHandle: 'out', targetHandle: 'in' });
    expect(sidesFor(placeCard('b', -CARD_WIDTH - 80, 300))).toEqual({ sourceHandle: 'out-bottom', targetHandle: 'in-top' });
  });

  it('目標在同一欄的下方或上方：上下直接連，不繞到側邊', () => {
    expect(sidesFor(placeCard('b', 40, 400))).toEqual({ sourceHandle: 'out-bottom', targetHandle: 'in-top' });
    expect(sidesFor(placeCard('b', 40, -400))).toEqual({ sourceHandle: 'out-top', targetHandle: 'in-bottom' });
  });

  it('接在某一列的線（方法、表）不改', () => {
    const rowEdge = { ...edge, sourceHandle: 'out:row', targetHandle: 'in:table:x' };

    expect(resolveEdgeSides(rowEdge, new Map([['a', placeCard('a', 0, 0)], ['b', placeCard('b', 40, 400)]]))).toEqual({ sourceHandle: 'out:row', targetHandle: 'in:table:x' });
  });
});
