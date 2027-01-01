import { describe, expect, it } from 'vitest';
import type { CardModel } from '../view-data/card-model';
import type { Region } from '../view-data/regions';
import { applyDepth, formatDepthKey, type DepthRequest } from './review-depth';
import { createCollapseLinks, createTestDepths } from '../test/depth-fixtures';

function createCard(id: string, region: Region, options: { page?: boolean; changed?: boolean } = {}): CardModel {
  return {
    id, kind: options.page ? 'page' : 'file', title: id, tag: '', detail: '', region, members: [], footer: [], changed: options.changed ?? false,
    dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100,
  };
}

function mapCards(cardList: readonly CardModel[]): Map<string, CardModel> {
  return new Map(cardList.map((card) => [card.id, card]));
}

const cards = mapCards([
  createCard('route', 'frontend', { page: true }),
  createCard('Page', 'frontend'),
  createCard('List', 'frontend'),
  createCard('Row', 'frontend'),
  createCard('Cell', 'frontend', { changed: true }),
  createCard('Icon', 'frontend'),
  createCard('Badge', 'frontend'),
  createCard('Table', 'frontend'),
  createCard('Shared', 'frontend'),
  createCard('Query', 'backend'),
  createCard('Service', 'backend'),
  createCard('Repository', 'backend', { changed: true }),
  createCard('Mapper', 'backend'),
]);

const treeChains = [
  ['route', 'Page', 'List', 'Row', 'Cell'],
  ['Query', 'Service', 'Repository'],
  ['route', 'Page', 'List', 'Row', 'Icon'],
  ['route', 'Page', 'List', 'Badge'],
  ['Query', 'Service', 'Mapper'],
  ['route', 'Page', 'Table'],
];

const TREE_DEPTHS = { List: 1, Row: 2, Cell: 3, Icon: 3, Badge: 2, Table: 1, Service: 1, Repository: 2, Mapper: 2 };
const SHARED_DEPTHS = { List: 1, Table: 1, Shared: 2, Row: 2, Badge: 2 };

function requestDepth(overrides: Record<string, boolean> = {}, chains: string[][] = treeChains, cardsById: ReadonlyMap<string, CardModel> = cards, depthsByCard: Record<string, number> = TREE_DEPTHS): DepthRequest {
  return {
    cards: cardsById, links: createCollapseLinks(chains), cardDepths: createTestDepths(cardsById, depthsByCard), anchors: new Set(['route', 'Query']),
    depths: { frontend: 1, backend: 1 }, overrides: new Map(Object.entries(overrides)), unitKey: 'unit',
  };
}

describe('不是規則：格式契約', () => {
  it('深度照 ViewData 給的算：卡片比預設深度淺，就打開它底下那一層', () => {
    const deeper = applyDepth(requestDepth());
    const shallower = applyDepth({ ...requestDepth(), cardDepths: new Map([...requestDepth().cardDepths, ['List', 0]]) });

    expect(deeper.cards.has('Row')).toBe(false);
    expect(shallower.cards.has('Row')).toBe(true);
  });

  it('ViewData 沒給深度的卡不算層、不出現展開按鈕', () => {
    const view = applyDepth({ ...requestDepth(), cardDepths: new Map([...requestDepth().cardDepths].filter(([key]) => key !== 'Table')) });

    expect(view.cards.get('Table')?.depthToggle).toBeUndefined();
  });
});

describe('不是規則：計算細節', () => {
  it('兩張收起的卡底下共用同一個檔案時，兩張都是它的代表，不會挑其中一張', () => {
    const chains = [['route', 'Page', 'List', 'Shared'], ['route', 'Page', 'List', 'Row'], ['route', 'Page', 'Table', 'Shared'], ['route', 'Page', 'Table', 'Badge']];
    const view = applyDepth(requestDepth({}, chains, cards, SHARED_DEPTHS));

    expect(view.resolve('Shared').sort()).toEqual(['List', 'Table']);
    expect(view.isHidden('Shared')).toBe(true);
  });

  it('記下每張看得到的卡是被哪張卡展開出來的', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'List')]: true }));

    expect(view.owners.get('List')).toBe('Page');
    expect(view.owners.get('Row')).toBe('List');
    expect(view.owners.get('Cell')).toBe('Row');
  });

  it('同一張卡也被另一張展開的卡用到時，另外記下來', () => {
    const chains = [['route', 'Page', 'List', 'Shared'], ['route', 'Page', 'Table', 'Shared'], ['route', 'Page', 'Table', 'Badge']];
    const view = applyDepth({ ...requestDepth({}, chains, cards, SHARED_DEPTHS), depths: { frontend: 2, backend: 1 } });
    const owner = view.owners.get('Shared');

    expect(['List', 'Table']).toContain(owner);
    expect(view.sharedOwners.get('Shared')).toEqual(owner === 'List' ? ['Table'] : ['List']);
  });
});
