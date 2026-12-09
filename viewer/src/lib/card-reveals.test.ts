import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import { mapRevealedCards, walkLinked, type CardEdge } from './card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id } as CardModel]));
const cardEdges: CardEdge[] = [['page', 'summary'], ['page', 'tables', true], ['tables', 'api']];

describe('改動沒碰到的下游不算改動的下游', () => {
  it('從改動往下找會經過的入口，不穿過改動沒碰到的線', () => {
    expect([...walkLinked(['page'], cardEdges, 0)].sort()).toEqual(['page', 'summary']);
    expect([...walkLinked(['api'], cardEdges, 1)].sort()).toEqual(['api', 'page', 'tables']);
  });
});

describe('左邊清單點眼睛，一張一張叫出卡片', () => {
  it('叫出來的卡記住是哪個選取叫出來的；同一張被叫兩次以先叫的為準；叫自己或不存在的卡不算', () => {
    const pins = [{ key: 'summary', owner: 'page' }, { key: 'summary', owner: 'tables' }, { key: 'page', owner: 'page' }, { key: 'missing', owner: 'page' }];

    expect([...mapRevealedCards({ cards, changesOnly: true, pins })]).toEqual([['summary', 'page']]);
  });

  it('一般模式本來就畫出全部的卡，不用叫', () => {
    expect(mapRevealedCards({ cards, pins: [{ key: 'summary', owner: 'page' }] }).size).toBe(0);
  });
});
