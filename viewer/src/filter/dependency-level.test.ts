import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import type { DependencyMap, DependencyUnit } from '../view-data/architecture';
import { parseViewData } from '../view-data/parse-view-data';
import { EXPLORER_UNIT_THRESHOLD, selectDefaultLayout, selectDependencyLevel } from './dependency-level';

const createUnit = (id: string, kind: DependencyUnit['kind'], parent?: string): DependencyUnit => ({
  id, name: id.split(/[:/]/).at(-1) ?? id, kind, region: 'backend', parent, class_count: 1,
});

const MAP: DependencyMap = {
  units: [
    createUnit('backend:Ims.Api', 'project'),
    createUnit('cs:Ims.Api.OrderController', 'class', 'backend:Ims.Api'),
    createUnit('backend:Ims.Service', 'project'),
    createUnit('backend:Ims.Service/Orders', 'namespace', 'backend:Ims.Service'),
    createUnit('cs:Ims.Service.Orders.OrderService', 'class', 'backend:Ims.Service/Orders'),
  ],
  externals: [
    { id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 3 },
    { id: 'http', kind: 'http', name: 'http', members: ['payments.example.com'], count: 1 },
  ],
  levels: [
    {
      units: [{ id: 'backend:Ims.Api', rank: 0 }, { id: 'backend:Ims.Service', rank: 1 }],
      edges: [
        { from: 'backend:Ims.Api', to: 'backend:Ims.Service', count: 85, kinds: { calls: 85 } },
        { from: 'backend:Ims.Service', to: 'database', count: 3, kinds: { reads: 2, writes: 1 } },
      ],
    },
    { scope: 'backend:Ims.Api', units: [{ id: 'cs:Ims.Api.OrderController', rank: 0 }], edges: [] },
    {
      scope: 'backend:Ims.Service',
      units: [{ id: 'backend:Ims.Service/Orders', rank: 0 }],
      edges: [{ from: 'backend:Ims.Api', to: 'backend:Ims.Service/Orders', count: 85, kinds: { calls: 85 } }],
    },
    {
      scope: 'backend:Ims.Service/Orders',
      units: [{ id: 'cs:Ims.Service.Orders.OrderService', rank: 0 }],
      edges: [{ from: 'cs:Ims.Service.Orders.OrderService', to: 'database', count: 3, kinds: { reads: 2, writes: 1 }, violation: true }],
      cycles: [],
    },
  ],
};

describe('selectDependencyLevel', () => {
  it('最上層交出每個專案的排法，外部群組只留有線連到的', () => {
    const level = selectDependencyLevel(MAP, null);

    expect(level?.scope).toBeUndefined();
    expect(level?.cards.map((card) => [card.unit.id, card.rank, card.expandable])).toEqual([
      ['backend:Ims.Api', 0, true],
      ['backend:Ims.Service', 1, true],
    ]);
    expect(level?.externals.map((group) => group.id)).toEqual(['database']);
    expect(level?.edges.map((edge) => edge.count)).toEqual([85, 3]);
  });

  it('展開一個 namespace：交出從專案一路到它的路徑，類別卡不能再展開', () => {
    const level = selectDependencyLevel(MAP, 'backend:Ims.Service/Orders');

    expect(level?.trail.map((unit) => unit.id)).toEqual(['backend:Ims.Service', 'backend:Ims.Service/Orders']);
    expect(level?.cards.map((card) => card.expandable)).toEqual([false]);
    expect(level?.edges[0]?.violation).toBe(true);
  });

  it('線另一端在外面的單元另外列出來，讓畫面畫在展開的框外', () => {
    const level = selectDependencyLevel(MAP, 'backend:Ims.Service');

    expect(level?.outside.map((unit) => unit.id)).toEqual(['backend:Ims.Api']);
    expect(level?.externals).toEqual([]);
  });

  it('類別或不存在的單元沒有下一層', () => {
    expect(selectDependencyLevel(MAP, 'cs:Ims.Service.Orders.OrderService')).toBeUndefined();
    expect(selectDependencyLevel(MAP, 'backend:Missing')).toBeUndefined();
  });
});

describe('循環裡的卡片', () => {
  const ring = (from: string, to: string, count: number) => ({ from: `frontend:${from}`, to: `frontend:${to}`, count, kinds: { calls: count }, in_cycle: true });
  const folder = (name: string): DependencyUnit => ({ ...createUnit(`frontend:${name}`, 'folder'), region: 'frontend' });
  const cycleBreaks = [{ references: 1, exact: true, edges: [{ from: 'frontend:model', to: 'frontend:eform', count: 1 }] }];
  const CYCLE_MAP: DependencyMap = {
    units: ['model', 'eform', 'insight', 'lib'].map(folder),
    externals: [],
    levels: [{
      units: [{ id: 'frontend:model', rank: 1, cycle: 0 }, { id: 'frontend:eform', rank: 1, cycle: 0 }, { id: 'frontend:insight', rank: 1, cycle: 0 }, { id: 'frontend:lib', rank: 2 }],
      edges: [ring('eform', 'model', 209), ring('insight', 'model', 84), ring('model', 'eform', 1), ring('insight', 'eform', 3), ring('eform', 'insight', 2), { from: 'frontend:model', to: 'frontend:lib', count: 4, kinds: { calls: 4 } }],
      cycles: [['frontend:eform', 'frontend:insight', 'frontend:model']],
      cycle_breaks: cycleBreaks,
    }],
  };

  it('數出循環裡有幾個成員用到它、它用到幾個，循環外的線不算', () => {
    const level = selectDependencyLevel(CYCLE_MAP, null);
    const linksById = new Map(level?.cards.map((card) => [card.unit.name, card.cycleLinks]));

    expect(linksById.get('model')).toEqual({ usedBy: 2, uses: 1 });
    expect(linksById.get('eform')).toEqual({ usedBy: 2, uses: 2 });
    expect(linksById.get('lib')).toBeUndefined();
    expect(level?.cycleBreaks).toEqual(cycleBreaks);
  });
});

describe('示範資料的相依地圖', () => {
  const demoMap = parseViewData(demoText).architecture?.dependencies;

  it('解得開，後端自己從第 0 列排起，測試和根目錄檔案只留數量，線上帶著關係種類', () => {
    const level = demoMap === undefined ? undefined : selectDependencyLevel(demoMap, null);
    const backend = level?.cards.find((card) => card.unit.id === 'backend:Shop.Api');
    const ordersToBackend = level?.edges.find((edge) => edge.from === 'frontend:orders' && edge.to === 'backend:Shop.Api');

    expect(backend?.rank).toBe(0);
    expect(level?.cards.map((card) => card.unit.name)).not.toContain('test');
    expect([level?.skippedTestClasses, level?.skippedRootFiles]).toEqual([1, 1]);
    expect(ordersToBackend?.kinds).toEqual({ requests: 3 });
  });
});

describe('一層預設怎麼畫', () => {
  const createLevel = (count: number, scope?: string) => ({ scope, units: Array.from({ length: count }, (_, index) => ({ id: `u${index}`, rank: 0 })) });

  it('展開的一層超過門檻才預設用探索模式，最上層一律是圖', () => {
    expect(EXPLORER_UNIT_THRESHOLD).toBe(25);
    expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD - 1, 'frontend:eform'))).toBe('graph');
    expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD, 'frontend:eform'))).toBe('explorer');
    expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD))).toBe('graph');
  });
});
