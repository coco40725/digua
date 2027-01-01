import { describe, expect, it } from 'vitest';
import { buildFocusStructure, describeFrameLabel } from '../../layout/focus-canvas';
import type { LayoutGroup } from '../../view-data/layout-groups';
import type { SystemProject } from '../../view-data/architecture';
import type { SystemClass } from '../../view-data/raw/architecture';
import { createFlatGroups, createViewData } from '../../test/view-data-fixtures';

const cls = (key: string, members: string[], uses: SystemClass['uses'] = []): SystemClass => ({ key, name: key.split('.').at(-1) ?? key, path: `src/${key}.cs`, members, uses });

const projects = [
  {
    name: 'Shop.Api', path: 'Shop.Api', region: 'backend', modules: [
      { name: 'Shop.Api.Orders', classes: [cls('Shop.Api.Orders.OrderController', ['Get', 'Put'], [{ target: 'class:Shop.Core.Orders.OrderService', kind: 'calls', member: 'Get', target_member: 'Load' }])] },
    ],
  },
  {
    name: 'Shop.Core', path: 'Shop.Core', region: 'backend', modules: [
      { name: 'Shop.Core.Orders', classes: [
        cls('Shop.Core.Orders.OrderService', ['Load', 'Save', 'Audit'], [{ target: 'table:orders', kind: 'reads', member: 'Load' }, { target: 'table:orders', kind: 'writes', member: 'Save' }]),
        cls('Shop.Core.Orders.OrderReport', ['Build'], [{ target: 'table:orders', kind: 'reads', member: 'Build' }]),
      ] },
    ],
  },
] as unknown as SystemProject[];
const report = createViewData({ architecture: { map: { projects, links: [] }, groups: createFlatGroups(projects) } });

const focus = (startIds: string[]) => buildFocusStructure({ report, starts: new Map(startIds.map((id) => [id, 'both'])), expandedCards: new Set() });
const listFrames = (groups: readonly LayoutGroup[]): string[] => groups.flatMap((group) => [...(group.level > 0 ? [group.label] : []), ...listFrames(group.children.filter((child): child is LayoutGroup => typeof child !== 'string'))]);

const controllerGet = 'Shop.Api.Orders.OrderController#Get';

describe('功能：局部圖', () => {
  describe('規則：只畫選到的東西和直接相連的類別', () => {
    it('選 `orders` 表，只畫它和直接讀寫它的 `OrderReport`、`OrderService`', () => {
      const structure = focus(['table:orders']);

      expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Core.Orders.OrderReport', 'class:Shop.Core.Orders.OrderService', 'table:orders']);
      expect(structure.edges.map((edge) => `${edge.source}>${edge.target}|${edge.kind}`).sort()).toEqual([
        'class:Shop.Core.Orders.OrderReport>table:orders|reads', 'class:Shop.Core.Orders.OrderService>table:orders|reads', 'class:Shop.Core.Orders.OrderService>table:orders|writes',
      ]);
    });

    it('選一個方法，只畫呼叫它的和它呼叫的', () => {
      const structure = focus(['Shop.Core.Orders.OrderService#Load']);

      expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Api.Orders.OrderController', 'class:Shop.Core.Orders.OrderService', 'table:orders']);
      expect(structure.edges.some((edge) => edge.kind === 'writes')).toBe(false);
    });

    it('選 API 的方法，只畫到它呼叫的類別，再下一層的表不畫', () => {
      const structure = focus([controllerGet]);

      expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Api.Orders.OrderController', 'class:Shop.Core.Orders.OrderService']);
    });

    it('把選取隱藏，只留它自己那張卡', () => {
      const structure = buildFocusStructure({ report, starts: new Map([['table:orders', 'hidden']]), expandedCards: new Set() });

      expect(structure.cards.map((card) => card.id)).toEqual(['table:orders']);
    });
  });

  describe('規則：卡片只列用到的方法，其他的寫還有幾個', () => {
    it('`OrderService` 列 `Load`、`Save`，下面寫「＋ 其他 1 個」', () => {
      const service = focus(['table:orders']).cards.find((card) => card.id === 'class:Shop.Core.Orders.OrderService');

      expect(service?.members.map((row) => row.label)).toEqual(['Load', 'Save']);
      expect(service?.moreLabel).toBe('＋ 其他 1 個');
    });
  });

  describe('規則：每張卡外面有框，寫出在哪個專案的哪個資料夾', () => {
    it('框名寫「Shop.Core › Orders」', () => {
      expect(listFrames(focus(['Shop.Core.Orders.OrderService#Load']).groups).sort()).toEqual(['Shop.Api › Orders', 'Shop.Core › Orders']);
    });

    it('專案名只寫一次，後面接專案底下的位置', () => {
      const frontend = { name: 'eform/productionRecord' };

      expect(describeFrameLabel(frontend, 'frontend/src/eform/productionRecord/pages/recordPage')).toBe('eform/productionRecord › pages/recordPage');
      expect(describeFrameLabel(frontend, 'frontend/src/eform/productionRecord')).toBe('eform/productionRecord');
      expect(describeFrameLabel({ name: 'Shop.Core' }, 'Shop.Core.Orders')).toBe('Shop.Core › Orders');
      expect(describeFrameLabel({ name: 'Shop.Core' }, 'Legacy.Orders')).toBe('Shop.Core › Legacy.Orders');
    });

    it('框名寫過的資料夾，卡片上不再寫', () => {
      const structure = focus(['Shop.Core.Orders.OrderService#Load']);

      expect(structure.cards.every((card) => card.location === undefined || !listFrames(structure.groups).some((label) => label.endsWith(card.location ?? '')))).toBe(true);
    });
  });
});
