import { describe, expect, it } from 'vitest';
import type { CardModel } from '../../view-data/card-model';
import type { Region } from '../../view-data/regions';
import { applyDepth, formatDepthKey, type DepthRequest } from '../../filter/review-depth';
import { createCollapseLinks, createTestDepths } from '../../test/depth-fixtures';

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

function requestDepth(overrides: Record<string, boolean> = {}, chains: string[][] = treeChains, cardsById: ReadonlyMap<string, CardModel> = cards, depthsByCard: Record<string, number> = TREE_DEPTHS): DepthRequest {
  return {
    cards: cardsById, links: createCollapseLinks(chains), cardDepths: createTestDepths(cardsById, depthsByCard), anchors: new Set(['route', 'Query']),
    depths: { frontend: 1, backend: 1 }, overrides: new Map(Object.entries(overrides)), unitKey: 'unit',
  };
}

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

const changesOnly = (pins: { key: string; owner: string }[] = []) => applyDepth({ ...requestDepth(), changesOnly: true, pins });

describe('功能：MR 審核的畫布', () => {
  describe('規則：有改動的卡一定畫出來，中間略過的檔案寫出經過幾個', () => {
    it('改動藏在很深的地方也畫，接在最近一張看得到的上層卡下面', () => {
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

    it('中間三個檔案沒改，改動的卡寫「中間經過 3 個檔案」', () => {
      const view = changesOnly();

      expect(view.cards.get('Cell')?.skipped?.label).toBe('中間經過 3 個檔案');
    });
  });

  describe('規則：只看改動時，只留改動的卡、路由卡和後端 API 入口', () => {
    it('路由底下只是路過的頁面元件也藏起來', () => {
      const view = changesOnly();

      expect([...view.cards.keys()].sort()).toEqual(['Cell', 'Query', 'Repository', 'route']);
      expect(view.hiddenCount).toBe([...applyDepth(requestDepth()).cards.keys()].filter((key) => !view.cards.has(key)).length);
    });
  });

  describe('規則：改動走得到的資料表和外部服務，一打開就畫出來', () => {
    it('改動往下走到的表和外部服務，不用點就在畫面上', () => {
      const withEnds = mapCards([...cards.values(), createCard('orders', 'database'), createCard('payments', 'external')]);
      const view = applyDepth({ ...requestDepth({}, treeChains, withEnds), changesOnly: true, anchors: new Set(['route', 'Query', 'orders', 'payments']) });

      expect(view.cards.has('orders')).toBe(true);
      expect(view.cards.has('payments')).toBe(true);
    });

    it('不在改動路上的表先藏著，點了才出現', () => {
      const withTable = mapCards([...cards.values(), createCard('Unrelated', 'backend'), createCard('audit', 'database')]);
      const hidden = applyDepth({ ...requestDepth({}, treeChains, withTable), changesOnly: true });
      const shown = applyDepth({ ...requestDepth({}, treeChains, withTable), changesOnly: true, pins: [{ key: 'audit', owner: 'Unrelated' }] });

      expect(hidden.cards.has('audit')).toBe(false);
      expect(shown.cards.get('audit')?.revealed).toBe(true);
    });
  });

  describe('規則：可以點眼睛把藏起來的鄰居叫出來，叫出來的卡會標記', () => {
    it('叫出來的卡標成點開的，本來就在畫面上的不標', () => {
      const view = changesOnly([{ key: 'List', owner: 'Cell' }, { key: 'route', owner: 'Cell' }]);

      expect(view.cards.get('List')?.revealed).toBe(true);
      expect(view.cards.has('Table')).toBe(false);
      expect(view.cards.get('route')?.revealed).toBeUndefined();
    });

    it('看全部卡片時叫卡，不會多出標記', () => {
      expect(applyDepth({ ...requestDepth(), pins: [{ key: 'Query', owner: 'Cell' }] }).cards.get('Query')?.revealed).toBeUndefined();
    });
  });

  describe('規則：看全部卡片時先畫到第 1 層，更深的收起來，卡上寫底下還有幾個檔案', () => {
    it('第 1 層的卡寫「底下還有 3 個檔案」', () => {
      const view = applyDepth(requestDepth());

      expect([...view.cards.keys()].sort()).toEqual(['Cell', 'List', 'Page', 'Query', 'Repository', 'Service', 'Shared', 'Table', 'route']);
      expect(view.resolve('Row')).toEqual(['List']);
      expect(view.resolve('Mapper')).toEqual(['Service']);
      expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: true, label: '底下還有 3 個檔案', changed: false });
    });

    it('底下沒有更深的卡，就沒有展開按鈕', () => {
      expect(applyDepth(requestDepth()).cards.get('Table')?.depthToggle).toBeUndefined();
    });

    it('前端收起來，後端照自己的深度，不會跟著不見', () => {
      const view = applyDepth({ ...requestDepth(), depths: { frontend: 0, backend: 2 } });

      expect(view.resolve('List')).toEqual(['Page']);
      expect(view.cards.has('Repository')).toBe(true);
    });
  });

  describe('規則：卡片可以一層一層打開，也可以一次全部打開或收起', () => {
    it('點開一張，只多出它底下那一層', () => {
      const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'List')]: true }));

      expect(view.cards.has('Row')).toBe(true);
      expect(view.cards.has('Badge')).toBe(true);
      expect(view.resolve('Icon')).toEqual(['Row']);
      expect(view.owners.get('Cell')).toBe('Row');
      expect(view.cards.get('List')?.depthToggle).toMatchObject({ open: false, label: '收起' });
    });

    it('按全部展開，底下藏的一次都打開', () => {
      const folded = applyDepth(requestDepth());
      const openKeys = folded.cards.get('List')?.depthToggle?.openKeys ?? [];
      const opened = applyDepth(requestDepth(Object.fromEntries(openKeys.map((key) => [key, true]))));

      expect(['Row', 'Cell', 'Icon', 'Badge'].every((key) => opened.cards.has(key))).toBe(true);
      expect(opened.cards.get('List')?.depthToggle?.open).toBe(false);
    });

    it('收起一張，底下的全部收進它', () => {
      const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Page')]: false }));

      expect(view.resolve('List')).toEqual(['Page']);
      expect(view.resolve('Table')).toEqual(['Page']);
    });
  });

  describe('規則：只包著一個檔案的卡自動打開，一路開到有分岔或有改動的地方', () => {
    it('一層包一層的外殼直接展開，停在有兩個以上子檔案的那張', () => {
      const view = applyDepth(requestDepth({}, shellChains, createShellCards(false), shellDepths));

      expect(['Shell', 'Inner', 'Branch'].every((key) => view.cards.has(key))).toBe(true);
      expect(view.resolve('Left')).toEqual(['Branch']);
    });

    it('外殼本身有改動，就停在它身上', () => {
      const view = applyDepth(requestDepth({}, shellChains, createShellCards(true), shellDepths));

      expect(view.resolve('Inner')).toEqual(['Shell']);
    });

    it('自己按了收起，就不會再自動打開', () => {
      const view = applyDepth(requestDepth({ [formatDepthKey('frontend', 'unit', 'Shell')]: false }, shellChains, createShellCards(false), shellDepths));

      expect(view.resolve('Inner')).toEqual(['Shell']);
    });
  });
});
