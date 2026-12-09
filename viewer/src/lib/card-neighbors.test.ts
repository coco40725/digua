import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import { mapCardNeighbors } from './card-neighbors';
import type { CardEdge } from './card-reveals';

const cards = new Map(['page', 'summary', 'tables', 'api'].map((id) => [id, { id, title: `${id}.ts` } as CardModel]));

describe('每張卡直接相連的上下游，給左邊清單列名字和數量', () => {
  it('列出一層的上游和下游，用卡片標題', () => {
    const neighbors = mapCardNeighbors([['page', 'summary'], ['summary', 'api'], ['page', 'summary']], cards);

    expect(neighbors.get('summary')).toEqual({ up: [{ id: 'page', title: 'page.ts' }], down: [{ id: 'api', title: 'api.ts' }] });
  });

  it('改動沒碰到的線不算改動卡的下游，但仍算對方的上游', () => {
    const cardEdges: CardEdge[] = [['page', 'summary'], ['page', 'tables', true]];
    const neighbors = mapCardNeighbors(cardEdges, cards);

    expect(neighbors.get('page')?.down.map((card) => card.id)).toEqual(['summary']);
    expect(neighbors.get('tables')?.up.map((card) => card.id)).toEqual(['page']);
  });
});
