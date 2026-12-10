import { describe, expect, it } from 'vitest';
import type { CardModel } from '../view-data/card-model';
import { buildDepthFrames } from './depth-frames';
import type { LayoutGroup } from '../view-data/layout-groups';
import { applyDepth, formatDepthKey } from '../filter/review-depth';
import { createCollapseLinks, createTestDepths } from '../test/depth-fixtures';

const createCard = (id: string, page = false): CardModel => ({
  id, kind: page ? 'page' : 'file', title: id, tag: '', detail: '', region: 'frontend', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100,
});

const describeGroup = (group: LayoutGroup | string): unknown => (typeof group === 'string' ? group : { [group.label]: group.children.map(describeGroup) });

function frameCards(chains: string[][], overrides: Record<string, boolean>, projects: Record<string, string> = {}) {
  const cardIds = [...new Set(chains.flat())];
  const cards = new Map(cardIds.map((id) => [id, createCard(id, id === 'route')]));
  const depthOverrides = new Map(Object.entries(overrides).map(([id, open]) => [formatDepthKey('frontend', 'unit', id), open]));
  const view = applyDepth({ cards, links: createCollapseLinks(chains), cardDepths: createTestDepths(cards, CHAIN_DEPTHS), anchors: new Set(), depths: { frontend: 1, backend: 1 }, overrides: depthOverrides, unitKey: 'unit' });

  return buildDepthFrames({ cards: [...view.cards.values()], view, overrides: depthOverrides, unitKey: 'unit', projectByCard: new Map(Object.entries(projects)) });
}

const CHAIN_DEPTHS = { List: 1, Table: 1, Shell: 1, Row: 2, Badge: 2, Inner: 2, Shared: 2, Cell: 3, Icon: 3 };

const chains = [['route', 'Page', 'List', 'Row'], ['route', 'Page', 'List', 'Badge'], ['route', 'Page', 'Table'], ['route', 'Page', 'Shell', 'Inner']];

describe('展開出來的卡片放進以父卡片命名的框', () => {
  it('展開的卡片和它的父卡片放在同一個框裡，框的收起就是父卡片的收起', () => {
    const plan = frameCards(chains, { List: true });
    const frontend = plan.groups[0];
    const listFrame = frontend?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');

    expect(listFrame?.children).toEqual(['List', 'Row', 'Badge']);
    expect(listFrame?.label).toBe('List 展開的 2 個檔案');
    expect(listFrame?.depthKey).toBe(formatDepthKey('frontend', 'unit', 'List'));
    expect(listFrame?.level).toBe(1);
    expect(plan.cards.find((card) => card.id === 'List')?.depthToggle).toBeUndefined();
  });

  it('第 0 層的頁面元件不畫框，只有一個子卡片、自動展開的外殼也不畫框', () => {
    const plan = frameCards(chains, {});

    expect(describeGroup(plan.groups[0] ?? '')).toEqual({ 前端: ['route', 'Page', 'List', 'Table', 'Shell', 'Inner'] });
  });

  it('框裡的卡片再展開，就是框裡的框', () => {
    const deeper = [...chains, ['route', 'Page', 'List', 'Row', 'Cell'], ['route', 'Page', 'List', 'Row', 'Icon']];
    const plan = frameCards(deeper, { List: true, Row: true });
    const listFrame = plan.groups[0]?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');
    const rowFrame = listFrame?.children.find((child): child is LayoutGroup => typeof child !== 'string');

    expect(rowFrame?.children).toEqual(['Row', 'Cell', 'Icon']);
    expect(rowFrame?.level).toBe(2);
  });

  it('同一張卡也被另一個展開的卡用到時，卡片底部標出來', () => {
    const shared = [['route', 'Page', 'List', 'Shared'], ['route', 'Page', 'List', 'Row'], ['route', 'Page', 'Table', 'Shared'], ['route', 'Page', 'Table', 'Badge']];
    const plan = frameCards(shared, { List: true, Table: true });

    expect(plan.cards.find((card) => card.id === 'Shared')?.footer.some((line) => line.startsWith('也被'))).toBe(true);
  });
});

describe('卡片依專案分群', () => {
  const projects = { Page: 'web', List: 'web', Table: 'ui-kit', Shell: 'web', Inner: 'web', Row: 'web', Badge: 'web' };

  it('同一個專案的卡片放進以專案命名的群組，查不到專案的留在區裡', () => {
    const plan = frameCards(chains, {}, projects);

    expect(describeGroup(plan.groups[0] ?? '')).toEqual({ 前端: ['route', { web: ['Page', 'List', 'Shell', 'Inner'] }, { 'ui-kit': ['Table'] }] });
  });

  it('展開的框放在父卡片所屬的專案裡', () => {
    const plan = frameCards(chains, { List: true }, projects);
    const web = plan.groups[0]?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.label === 'web');
    const listFrame = web?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');

    expect(listFrame?.children).toEqual(['List', 'Row', 'Badge']);
    expect(listFrame?.level).toBe(2);
  });
});

describe('誰收著誰繞成圈時，卡片照樣放得進排版圖', () => {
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
