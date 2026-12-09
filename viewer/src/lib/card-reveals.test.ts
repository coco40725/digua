import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import { createReachLookup, isOutsideReach, mapRevealedCards, walkLinked, type CardEdge } from './card-reveals';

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

describe('收在改動卡底下的檔案，它們的線不算改動的下游', () => {
  it('收起來的檔案只有在改動碰得到時，線才算從改動卡往下', () => {
    const findReach = createReachLookup(cardEdges);

    expect(isOutsideReach('page', 'tables', findReach)).toBe(true);
    expect(isOutsideReach('page', 'summary', findReach)).toBe(false);
    expect(isOutsideReach('page', 'page', findReach)).toBe(false);
  });
});
