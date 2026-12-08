import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import type { Region } from './regions';
import { applyDepth, formatDepthKey, measureDepths, type DepthRequest } from './review-depth';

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
  ['route', 'Page', 'List', 'Row', 'Cell', 'Query', 'Service', 'Repository'],
  ['route', 'Page', 'List', 'Row', 'Icon'],
  ['route', 'Page', 'List', 'Badge', 'Query', 'Service', 'Mapper'],
  ['route', 'Page', 'Table'],
];

function requestDepth(overrides: Record<string, boolean> = {}, chains: string[][] = treeChains, cardsById: ReadonlyMap<string, CardModel> = cards): DepthRequest {
  return { cards: cardsById, pathChains: chains, depths: { frontend: 1, backend: 1 }, overrides: new Map(Object.entries(overrides)), unitKey: 'unit' };
}

describe('measureDepths', () => {
  it('前端從頁面元件算第 0 層、路由卡不算層，後端從第一個類別重新算', () => {
    const depths = measureDepths(cards, [treeChains[0] ?? []]);

    expect(Object.fromEntries(depths)).toEqual({ Page: 0, List: 1, Row: 2, Cell: 3, Query: 0, Service: 1, Repository: 2 });
  });

  it('同一張卡在兩條路徑上，取比較淺的那一層', () => {
    const depths = measureDepths(cards, [treeChains[0] ?? [], ['route', 'Page', 'Row']]);

    expect(depths.get('Row')).toBe(1);
  });
});

describe('applyDepth', () => {
  it('預設展開到第 1 層：更深的卡片併進第 1 層那張，卡片標出底下幾個、幾個有改動', () => {
    const view = applyDepth(requestDepth());

    expect([...view.cards.keys()].sort()).toEqual(['List', 'Page', 'Query', 'Service', 'Shared', 'Table', 'route']);
    expect(view.resolve('Cell')).toBe('List');
    expect(view.resolve('Repository')).toBe('Service');
    expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: true, label: '▸ 底下還有 4 個檔案（1 個有改動）', changed: true });
  });

  it('前端收起來不會把後端藏起來，後端另外照自己的深度', () => {
    const view = applyDepth({ ...requestDepth(), depths: { frontend: 0, backend: 2 } });

    expect(view.resolve('List')).toBe('Page');
    expect(view.cards.has('Repository')).toBe(true);
  });

  it('單張點開只多開那一張底下的一層', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'List')]: true }));

    expect(view.cards.has('Row')).toBe(true);
    expect(view.cards.has('Badge')).toBe(true);
    expect(view.resolve('Cell')).toBe('Row');
    expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: false, label: '收起' });
  });

  it('單張收起淺層的卡，底下的全部併進它', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Page')]: false }));

    expect(view.resolve('List')).toBe('Page');
    expect(view.resolve('Table')).toBe('Page');
  });

  it('沒有更深的卡片時不出現展開按鈕', () => {
    expect(applyDepth(requestDepth()).cards.get('Table')?.depthToggle).toBeUndefined();
  });

  it('兩張卡底下共用同一個檔案時，每條路徑各自併進自己那張，不會把兩張接在一起', () => {
    const chains = [['route', 'Page', 'List', 'Shared'], ['route', 'Page', 'List', 'Row'], ['route', 'Page', 'Table', 'Shared'], ['route', 'Page', 'Table', 'Badge']];
    const view = applyDepth(requestDepth({}, chains));

    expect(view.shownChains).toEqual([['route', 'Page', 'List'], ['route', 'Page', 'List'], ['route', 'Page', 'Table'], ['route', 'Page', 'Table']]);
    expect(view.resolveInChain(2, 'Shared')).toBe('Table');
  });

  it('記下每一區最深到第幾層，給標題的調整按鈕當上限', () => {
    expect(applyDepth(requestDepth()).deepest).toEqual({ frontend: 3, backend: 2 });
  });
});

describe('一層包一層的外殼', () => {
  const shellChains = [['route', 'Page', 'Shell', 'Inner', 'Branch', 'Left'], ['route', 'Page', 'Shell', 'Inner', 'Branch', 'Right']];
  const createShellCards = (changedShell: boolean) => mapCards([
    createCard('route', 'frontend', { page: true }),
    createCard('Page', 'frontend'),
    createCard('Shell', 'frontend', { changed: changedShell }),
    createCard('Inner', 'frontend'),
    createCard('Branch', 'frontend'),
    createCard('Left', 'frontend'),
    createCard('Right', 'frontend'),
  ]);

  it('沒改動、只有一個子檔案的卡片自動展開，開到分岔的那張才停', () => {
    const view = applyDepth(requestDepth({}, shellChains, createShellCards(false)));

    expect(view.shownChains[0]).toEqual(['route', 'Page', 'Shell', 'Inner', 'Branch']);
    expect(view.resolve('Left')).toBe('Branch');
  });

  it('有改動的外殼不自動展開，停在它身上給人看', () => {
    const view = applyDepth(requestDepth({}, shellChains, createShellCards(true)));

    expect(view.resolve('Inner')).toBe('Shell');
  });

  it('外殼按了收起就照使用者的意思收起來', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Shell')]: false }, shellChains, createShellCards(false)));

    expect(view.resolve('Inner')).toBe('Shell');
  });
});
