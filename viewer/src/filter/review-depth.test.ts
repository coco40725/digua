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

describe('卡片的深度照 ViewData 給的', () => {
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

describe('applyDepth', () => {
  it('有改動的卡片不管多深都畫出來，接在最近一張看得到的上層卡下面，中間沒改動的照舊收著', () => {
    const view = applyDepth(requestDepth());

    expect(view.cards.has('Cell')).toBe(true);
    expect(view.cards.has('Repository')).toBe(true);
    expect(view.cards.has('Row')).toBe(false);
    expect(view.owners.get('Cell')).toBe('List');
    expect(view.skipped.get('Cell')).toEqual({ owner: 'List', count: 1 });
    expect(view.cards.get('List')?.depthToggle?.label).toBe('底下還有 3 個檔案');
    expect(view.cards.get('Cell')?.skipped).toEqual({ label: '中間經過 1 個檔案', key: formatDepthKey('frontend', 'unit', 'List'), count: 1 });
    expect(view.cards.get('Repository')?.skipped).toBeUndefined();
  });

  it('全部展開的鑰匙一次打開這張卡底下藏的所有卡片', () => {
    const folded = applyDepth(requestDepth());
    const openKeys = folded.cards.get('List')?.depthToggle?.openKeys ?? [];
    const opened = applyDepth(requestDepth(Object.fromEntries(openKeys.map((key) => [key, true]))));

    expect(['Row', 'Cell', 'Icon', 'Badge'].every((key) => opened.cards.has(key))).toBe(true);
    expect(opened.cards.get('List')?.depthToggle?.open).toBe(false);
  });

  it('預設展開到第 1 層：更深、沒改動的卡片併進第 1 層那張，卡片標出底下還有幾個', () => {
    const view = applyDepth(requestDepth());

    expect([...view.cards.keys()].sort()).toEqual(['Cell', 'List', 'Page', 'Query', 'Repository', 'Service', 'Shared', 'Table', 'route']);
    expect(view.resolve('Row')).toEqual(['List']);
    expect(view.resolve('Mapper')).toEqual(['Service']);
    expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: true, label: '底下還有 3 個檔案', changed: false });
  });

  it('前端收起來不會把後端藏起來，後端另外照自己的深度', () => {
    const view = applyDepth({ ...requestDepth(), depths: { frontend: 0, backend: 2 } });

    expect(view.resolve('List')).toEqual(['Page']);
    expect(view.cards.has('Repository')).toBe(true);
  });

  it('單張點開只多開那一張底下的一層', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'List')]: true }));

    expect(view.cards.has('Row')).toBe(true);
    expect(view.cards.has('Badge')).toBe(true);
    expect(view.resolve('Icon')).toEqual(['Row']);
    expect(view.owners.get('Cell')).toBe('Row');
    expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: false, label: '收起' });
  });

  it('單張收起淺層的卡，底下的全部併進它', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Page')]: false }));

    expect(view.resolve('List')).toEqual(['Page']);
    expect(view.resolve('Table')).toEqual(['Page']);
  });

  it('沒有更深的卡片時不出現展開按鈕', () => {
    expect(applyDepth(requestDepth()).cards.get('Table')?.depthToggle).toBeUndefined();
  });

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

describe('一層包一層的外殼', () => {
  const shellChains = [['route', 'Page', 'Shell', 'Inner', 'Branch', 'Left'], ['route', 'Page', 'Shell', 'Inner', 'Branch', 'Right']];
  const shellDepths = { Shell: 1, Inner: 2, Branch: 3, Left: 4, Right: 4 };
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
    const view = applyDepth(requestDepth({}, shellChains, createShellCards(false), shellDepths));

    expect(['Shell', 'Inner', 'Branch'].every((key) => view.cards.has(key))).toBe(true);
    expect(view.resolve('Left')).toEqual(['Branch']);
  });

  it('有改動的外殼不自動展開，停在它身上給人看', () => {
    const view = applyDepth(requestDepth({}, shellChains, createShellCards(true), shellDepths));

    expect(view.resolve('Inner')).toEqual(['Shell']);
  });

  it('外殼按了收起就照使用者的意思收起來', () => {
    const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Shell')]: false }, shellChains, createShellCards(false), shellDepths));

    expect(view.resolve('Inner')).toEqual(['Shell']);
  });
});

describe('只看改動：一開始只畫改動和入口，點了才長出上下游', () => {
  const changesOnly = (pins: { key: string; owner: string }[] = []) => applyDepth({ ...requestDepth(), changesOnly: true, pins });

  it('只留改動卡，和改動會經過的路由卡、後端 API 入口；路由底下的頁面元件只是路過，也藏起來', () => {
    const view = changesOnly();

    expect([...view.cards.keys()].sort()).toEqual(['Cell', 'Query', 'Repository', 'route']);
    expect(view.hiddenCount).toBe([...applyDepth(requestDepth()).cards.keys()].filter((key) => !view.cards.has(key)).length);
  });

  it('藏起來的卡把線轉接到看得到的卡，改動卡標出中間經過幾個', () => {
    const view = changesOnly();

    expect(view.cards.get('Cell')?.skipped?.label).toBe('中間經過 3 個檔案');
  });

  it('叫出來的卡畫在畫面上並標成點開的，沒叫的照舊藏著；本來就在畫面上的不標', () => {
    const view = changesOnly([{ key: 'List', owner: 'Cell' }, { key: 'route', owner: 'Cell' }]);

    expect(view.cards.get('List')?.revealed).toBe(true);
    expect(view.cards.has('Table')).toBe(false);
    expect(view.cards.get('route')?.revealed).toBeUndefined();
  });

  it('改動往下走得到的資料表、外部服務一開始就畫出來，資料庫區不會是空的', () => {
    const withEnds = mapCards([...cards.values(), createCard('orders', 'database'), createCard('payments', 'external')]);
    const view = applyDepth({ ...requestDepth({}, treeChains, withEnds), changesOnly: true, anchors: new Set(['route', 'Query', 'orders', 'payments']) });

    expect(view.cards.has('orders')).toBe(true);
    expect(view.cards.has('payments')).toBe(true);
  });

  it('不在改動路上的資料表照樣先藏起來，點了才長出來', () => {
    const withTable = mapCards([...cards.values(), createCard('Unrelated', 'backend'), createCard('audit', 'database')]);
    const hidden = applyDepth({ ...requestDepth({}, treeChains, withTable), changesOnly: true });
    const shown = applyDepth({ ...requestDepth({}, treeChains, withTable), changesOnly: true, pins: [{ key: 'audit', owner: 'Unrelated' }] });

    expect(hidden.cards.has('audit')).toBe(false);
    expect(shown.cards.get('audit')?.revealed).toBe(true);
  });

  it('一般模式下叫卡片不會多標點開的', () => {
    expect(applyDepth({ ...requestDepth(), pins: [{ key: 'Query', owner: 'Cell' }] }).cards.get('Query')?.revealed).toBeUndefined();
  });
});
