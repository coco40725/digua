import { describe, expect, it } from 'vitest';
import type { CardModel } from '../../view-data/card-model';
import { buildDepthFrames } from '../../layout/depth-frames';
import type { LayoutGroup } from '../../view-data/layout-groups';
import { applyDepth, formatDepthKey } from '../../filter/review-depth';
import { createCollapseLinks, createTestDepths } from '../../test/depth-fixtures';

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

const projects = { Page: 'web', List: 'web', Table: 'ui-kit', Shell: 'web', Inner: 'web', Row: 'web', Badge: 'web' };

describe('功能：MR 審核的畫布', () => {
  describe('規則：展開出來的卡跟父卡片放在同一個框裡', () => {
    it('打開 `List`，框裡有 `List`、`Row`、`Badge`，框名寫「List 展開的 2 個檔案」，收起框就是收起 `List`', () => {
      const plan = frameCards(chains, { List: true });
      const frontend = plan.groups[0];
      const listFrame = frontend?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');

      expect(listFrame?.children).toEqual(['List', 'Row', 'Badge']);
      expect(listFrame?.label).toBe('List 展開的 2 個檔案');
      expect(listFrame?.depthKey).toBe(formatDepthKey('frontend', 'unit', 'List'));
      expect(listFrame?.level).toBe(1);
      expect(plan.cards.find((card) => card.id === 'List')?.depthToggle).toBeUndefined();
    });

    it('框裡的卡再展開，變成框裡的框', () => {
      const deeper = [...chains, ['route', 'Page', 'List', 'Row', 'Cell'], ['route', 'Page', 'List', 'Row', 'Icon']];
      const plan = frameCards(deeper, { List: true, Row: true });
      const listFrame = plan.groups[0]?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');
      const rowFrame = listFrame?.children.find((child): child is LayoutGroup => typeof child !== 'string');

      expect(rowFrame?.children).toEqual(['Row', 'Cell', 'Icon']);
      expect(rowFrame?.level).toBe(2);
    });

    it('頁面元件和自動展開的外殼不畫框', () => {
      const plan = frameCards(chains, {});

      expect(describeGroup(plan.groups[0] ?? '')).toEqual({ 前端: ['route', 'Page', 'List', 'Table', 'Shell', 'Inner'] });
    });

    it('一張卡同時被兩張展開的卡用到，底部寫「也被 Table 用到」這類的話', () => {
      const shared = [['route', 'Page', 'List', 'Shared'], ['route', 'Page', 'List', 'Row'], ['route', 'Page', 'Table', 'Shared'], ['route', 'Page', 'Table', 'Badge']];
      const plan = frameCards(shared, { List: true, Table: true });

      expect(plan.cards.find((card) => card.id === 'Shared')?.footer.some((line) => line.startsWith('也被'))).toBe(true);
    });
  });

  describe('規則：卡片照專案分框', () => {
    it('`web` 和 `ui-kit` 各一框，查不到專案的留在外面', () => {
      const plan = frameCards(chains, {}, projects);

      expect(describeGroup(plan.groups[0] ?? '')).toEqual({ 前端: ['route', { web: ['Page', 'List', 'Shell', 'Inner'] }, { 'ui-kit': ['Table'] }] });
    });

    it('展開的框放在父卡片的專案框裡', () => {
      const plan = frameCards(chains, { List: true }, projects);
      const web = plan.groups[0]?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.label === 'web');
      const listFrame = web?.children.find((child): child is LayoutGroup => typeof child !== 'string' && child.anchorId === 'List');

      expect(listFrame?.children).toEqual(['List', 'Row', 'Badge']);
      expect(listFrame?.level).toBe(2);
    });
  });
});
