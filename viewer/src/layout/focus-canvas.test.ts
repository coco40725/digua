import { describe, expect, it } from 'vitest';
import { buildFocusStructure } from './focus-canvas';
import type { LayoutGroup } from '../view-data/layout-groups';
import type { SystemProject } from '../view-data/architecture';
import type { SystemClass } from '../view-data/raw/architecture';
import { createFlatGroups, createViewData } from '../test/view-data-fixtures';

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

describe('系統架構的局部圖：只畫選取的東西和直接相連的類別', () => {
  it('選一張表，只畫這張表和直接讀寫它的類別，其他類別不畫', () => {
    const structure = focus(['table:orders']);

    expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Core.Orders.OrderReport', 'class:Shop.Core.Orders.OrderService', 'table:orders']);
    expect(structure.edges.map((edge) => `${edge.source}>${edge.target}|${edge.kind}`).sort()).toEqual([
      'class:Shop.Core.Orders.OrderReport>table:orders|reads', 'class:Shop.Core.Orders.OrderService>table:orders|reads', 'class:Shop.Core.Orders.OrderService>table:orders|writes',
    ]);
  });

  it('卡片只列用到的方法，其他方法收成「其他 N 個」', () => {
    const service = focus(['table:orders']).cards.find((card) => card.id === 'class:Shop.Core.Orders.OrderService');

    expect(service?.members.map((row) => row.label)).toEqual(['Load', 'Save']);
    expect(service?.moreLabel).toBe('＋ 其他 1 個');
  });

  it('選一個方法，只畫跟那個方法有關的線：呼叫它的、它呼叫的', () => {
    const structure = focus(['Shop.Core.Orders.OrderService#Load']);

    expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Api.Orders.OrderController', 'class:Shop.Core.Orders.OrderService', 'table:orders']);
    expect(structure.edges.some((edge) => edge.kind === 'writes')).toBe(false);
  });

  it('隱藏的選取只留它自己那張卡，不帶出相連的卡片', () => {
    const structure = buildFocusStructure({ report, starts: new Map([['table:orders', 'hidden']]), expandedCards: new Set() });

    expect(structure.cards.map((card) => card.id)).toEqual(['table:orders']);
  });

  it('每張類別卡外面有框，標出它在哪個專案的哪個資料夾', () => {
    expect(listFrames(focus(['Shop.Core.Orders.OrderService#Load']).groups).sort()).toEqual(['Shop.Api › Shop.Api.Orders', 'Shop.Core › Shop.Core.Orders']);
  });
});
