import { describe, expect, it } from 'vitest';
import type { CardModel } from '../../view-data/card-model';
import { mapCardNeighbors } from '../../view-data/card-neighbors';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id, title: `${id}.ts` } as CardModel]));

describe('功能：選取和上下游', () => {
  describe('規則：左邊列出選取的上下游，跟圖上的線一致', () => {
    it('列出直接用到它的和它用到的', () => {
      const neighbors = mapCardNeighbors([['page', 'summary'], ['summary', 'api'], ['page', 'summary']], cards);

      expect(neighbors.get('summary')).toEqual({ up: [{ id: 'page', title: 'page.ts' }], down: [{ id: 'api', title: 'api.ts' }] });
    });

    it('覆寫的寫「覆寫」和「父類別」；兩張卡之間也有一般呼叫時不寫', () => {
      const dispatchCards = new Map(['base', 'handler', 'iface', 'impl'].map((id) => [id, { id, title: id } as CardModel]));
      const neighbors = mapCardNeighbors([['base', 'handler', false, 'overrides'], ['iface', 'impl', false, 'implements'], ['impl', 'iface', false, 'calls'], ['iface', 'impl', false, 'calls']], dispatchCards);

      expect(neighbors.get('base')?.down).toEqual([{ id: 'handler', title: 'handler', relation: '覆寫' }]);
      expect(neighbors.get('handler')?.up).toEqual([{ id: 'base', title: 'base', relation: '父類別' }]);
      expect(neighbors.get('iface')?.down).toEqual([{ id: 'impl', title: 'impl' }]);
    });
  });
});
