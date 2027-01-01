import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import type { DependencyMap, DependencyUnit } from '../../view-data/architecture';
import { parseViewData } from '../../view-data/parse-view-data';
import { EXPLORER_UNIT_THRESHOLD, selectDefaultLayout, selectDependencyLevel } from '../../filter/dependency-level';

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

const demoMap = parseViewData(demoText).architecture?.dependencies;

const createLevel = (count: number, scope?: string) => ({ scope, units: Array.from({ length: count }, (_, index) => ({ id: `u${index}`, rank: 0 })) });

describe('功能：相依地圖', () => {
  describe('規則：外部服務只列有人用到的', () => {
    it('沒有線連到的外部群組不出現', () => {
      const level = selectDependencyLevel(MAP, null);

      expect(level?.scope).toBeUndefined();
      expect(level?.cards.map((card) => [card.unit.id, card.rank, card.expandable])).toEqual([
        ['backend:Ims.Api', 0, true],
        ['backend:Ims.Service', 1, true],
      ]);
      expect(level?.externals.map((group) => group.id)).toEqual(['database']);
      expect(level?.edges.map((edge) => edge.count)).toEqual([85, 3]);
    });
  });

  describe('規則：測試不畫在地圖上，只留數量', () => {
    it('示範報告的最上層沒有 `test` 這張卡，另外記下測試類別有 1 個、根目錄檔案有 1 個', () => {
      const level = demoMap === undefined ? undefined : selectDependencyLevel(demoMap, null);
      const backend = level?.cards.find((card) => card.unit.id === 'backend:Shop.Api');
      const ordersToBackend = level?.edges.find((edge) => edge.from === 'frontend:orders' && edge.to === 'backend:Shop.Api');

      expect(backend?.rank).toBe(0);
      expect(level?.cards.map((card) => card.unit.name)).not.toContain('test');
      expect([level?.skippedTestClasses, level?.skippedRootFiles]).toEqual([1, 1]);
      expect(ordersToBackend?.kinds).toEqual({ requests: 3 });
    });
  });

  describe('規則：一層一層往下看，路徑列可以回到上面任何一層', () => {
    it('展開 namespace 時寫出從專案到它的路徑，類別不能再往下展開', () => {
      const level = selectDependencyLevel(MAP, 'backend:Ims.Service/Orders');

      expect(level?.trail.map((unit) => unit.id)).toEqual(['backend:Ims.Service', 'backend:Ims.Service/Orders']);
      expect(level?.cards.map((card) => card.expandable)).toEqual([false]);
      expect(level?.edges[0]?.violation).toBe(true);
    });

    it('類別沒有下一層', () => {
      expect(selectDependencyLevel(MAP, 'cs:Ims.Service.Orders.OrderService')).toBeUndefined();
      expect(selectDependencyLevel(MAP, 'backend:Missing')).toBeUndefined();
    });
  });

  describe('規則：展開一層後，外面的單元收成上下兩條，卡上寫出跟外面誰相連', () => {
    it('線的另一端不在這一層，就另外列出來', () => {
      const level = selectDependencyLevel(MAP, 'backend:Ims.Service');

      expect(level?.outside.map((unit) => unit.id)).toEqual(['backend:Ims.Api']);
      expect(level?.externals).toEqual([]);
    });
  });

  describe('規則：一層有 25 張以上的卡，預設改用探索模式，最上層一律是圖', () => {
    it('卡片到 25 張才預設探索，最上層再多也是圖', () => {
      expect(EXPLORER_UNIT_THRESHOLD).toBe(25);
      expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD - 1, 'frontend:eform'))).toBe('graph');
      expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD, 'frontend:eform'))).toBe('explorer');
      expect(selectDefaultLayout(createLevel(EXPLORER_UNIT_THRESHOLD))).toBe('graph');
    });
  });
});
