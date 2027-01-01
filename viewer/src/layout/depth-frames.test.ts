import { describe, expect, it } from 'vitest';
import type { CardModel } from '../view-data/card-model';
import { buildDepthFrames } from './depth-frames';
import type { LayoutGroup } from '../view-data/layout-groups';

const createCard = (id: string, page = false): CardModel => ({
  id, kind: page ? 'page' : 'file', title: id, tag: '', detail: '', region: 'frontend', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100,
});

describe('不是規則：計算細節', () => {
  it('兩個框互相收著對方時，在其中一個斷開，每張卡都還找得到放的地方', () => {
    const cardIds = ['A', 'B', 'A1', 'A2', 'B1', 'B2'];
    const owners = new Map([['A', 'B'], ['B', 'A'], ['A1', 'A'], ['A2', 'A'], ['B1', 'B'], ['B2', 'B']]);
    const view = {
      cards: new Map(cardIds.map((id) => [id, createCard(id)])), resolve: (key: string) => [key], isHidden: () => false,
      owners, sharedOwners: new Map(), depths: new Map(cardIds.map((id) => [id, 1])), skipped: new Map(), hiddenCount: 0,
    };
    const plan = buildDepthFrames({ cards: [...view.cards.values()], view, overrides: new Map(), unitKey: 'unit', projectByCard: new Map() });
    const listPlaced = (children: readonly (LayoutGroup | string)[]): string[] => children.flatMap((child) => (typeof child === 'string' ? [child] : listPlaced(child.children)));

    expect(listPlaced(plan.groups).sort()).toEqual([...cardIds].sort());
  });
});
