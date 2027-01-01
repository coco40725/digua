import { describe, expect, it } from 'vitest';
import { buildFocusStructure } from '../../layout/focus-canvas';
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

const controllerGet = 'Shop.Api.Orders.OrderController#Get';
const serviceLoad = 'Shop.Core.Orders.OrderService#Load';
const shownFocus = (shown: string[]) => buildFocusStructure({ report, starts: new Map([[controllerGet, 'both']]), expandedCards: new Set(), shown: new Set(shown) });
const listEdges = (structure: ReturnType<typeof shownFocus>) => structure.edges.map((edge) => `${edge.source}>${edge.target}|${edge.kind}`).sort();

describe('功能：agent 聚焦', () => {
  describe('規則：只畫 agent 列出的卡和方法，隔幾層都畫，中間的線照接', () => {
    it('列出 API、服務和表，三張都畫，線照實際呼叫接', () => {
      const structure = shownFocus([controllerGet, serviceLoad, 'table:orders']);

      expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Api.Orders.OrderController', 'class:Shop.Core.Orders.OrderService', 'table:orders']);
      expect(listEdges(structure)).toEqual(['class:Shop.Api.Orders.OrderController>class:Shop.Core.Orders.OrderService|calls', 'class:Shop.Core.Orders.OrderService>table:orders|reads']);
    });

    it('沒列的類別、方法和它們的線都不畫', () => {
      const structure = shownFocus([controllerGet, serviceLoad, 'table:orders']);
      const service = structure.cards.find((card) => card.id === 'class:Shop.Core.Orders.OrderService');

      expect(structure.cards.some((card) => card.id === 'class:Shop.Core.Orders.OrderReport')).toBe(false);
      expect(service?.members.map((row) => row.label)).toEqual(['Load']);
      expect(structure.edges.some((edge) => edge.kind === 'writes')).toBe(false);
    });

    it('整張列出的類別，每個方法的線都畫', () => {
      const structure = shownFocus([controllerGet, 'class:Shop.Core.Orders.OrderService', 'table:orders']);

      expect(listEdges(structure)).toContain('class:Shop.Core.Orders.OrderService>table:orders|writes');
    });
  });
});
