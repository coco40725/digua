import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import { mapRevealedCards, toggleRevealSide, walkLinked, type CardEdge } from './card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id } as CardModel]));
const cardEdges: CardEdge[] = [['page', 'summary'], ['page', 'tables', true], ['tables', 'api']];

describe('改動沒碰到的下游不算改動的下游', () => {
  it('點改動卡往下長，只長出改動碰到的卡；往上長照舊', () => {
    const down = mapRevealedCards({ cards, cardEdges, changesOnly: true, reveals: [{ key: 'page', direction: 'down' }] });
    const up = mapRevealedCards({ cards, cardEdges, changesOnly: true, reveals: [{ key: 'tables', direction: 'up' }] });

    expect([...down.keys()]).toEqual(['summary']);
    expect([...up.keys()]).toEqual(['page']);
  });

  it('從改動往下找會經過的入口，不穿過改動沒碰到的線', () => {
    expect([...walkLinked(['page'], cardEdges, 0)].sort()).toEqual(['page', 'summary']);
    expect([...walkLinked(['api'], cardEdges, 1)].sort()).toEqual(['api', 'page', 'tables']);
  });
});

describe('長出上游、長出下游各自開關', () => {
  it('兩邊各自加上、各自收回', () => {
    expect(toggleRevealSide(undefined, 'down')).toBe('down');
    expect(toggleRevealSide('down', 'up')).toBe('both');
    expect(toggleRevealSide('both', 'down')).toBe('up');
    expect(toggleRevealSide('up', 'up')).toBeUndefined();
  });
});
