import { describe, expect, it } from 'vitest';
import type { CardModel } from '../../view-data/card-model';
import { mapRevealedCards } from '../../filter/card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id } as CardModel]));

describe('功能：MR 審核的畫布', () => {
  describe('規則：可以點眼睛把藏起來的鄰居叫出來，叫出來的卡會標記', () => {
    it('同一張卡被兩張卡叫，記第一張；叫自己或不存在的卡不算', () => {
      const pins = [{ key: 'summary', owner: 'page' }, { key: 'summary', owner: 'tables' }, { key: 'page', owner: 'page' }, { key: 'missing', owner: 'page' }];

      expect([...mapRevealedCards({ cards, changesOnly: true, pins })]).toEqual([['summary', 'page']]);
    });

    it('看全部卡片時本來就都畫了，不用叫', () => {
      expect(mapRevealedCards({ cards, pins: [{ key: 'summary', owner: 'page' }] }).size).toBe(0);
    });
  });
});
