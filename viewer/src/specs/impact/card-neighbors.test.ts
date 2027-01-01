import { describe, expect, it } from 'vitest';
import type { CardModel } from '../../view-data/card-model';
import { mapCardNeighbors } from '../../view-data/card-neighbors';
import type { CardEdge } from '../../filter/card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id, title: `${id}.ts` } as CardModel]));

describe('功能：追出改動影響到哪裡', () => {
  describe('規則：改動沒碰到的下游，不算進這次改動的影響', () => {
    it('頁面用到摘要和表格兩個元件，改動只走到摘要，下游名單就只列摘要', () => {
      const cardEdges: CardEdge[] = [['page', 'summary'], ['page', 'tables', true]];
      const neighbors = mapCardNeighbors(cardEdges, cards);

      expect(neighbors.get('page')?.down.map((card) => card.id)).toEqual(['summary']);
      expect(neighbors.get('tables')?.up.map((card) => card.id)).toEqual(['page']);
    });
  });
});
