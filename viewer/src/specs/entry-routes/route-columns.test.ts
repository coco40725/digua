import { describe, expect, it } from 'vitest';
import type { ViewData } from '../../view-data/view-data';
import type { RawImpactPath as ImpactPath } from '../../view-data/raw/impact-path';
import type { PathHop } from '../../view-data/review-units';
import { buildRouteColumns, describeRunningClass, findRouteDetailTarget, ROUTE_VIA_PREFIX } from '../../layout/route-columns';

const hop = (target: string, name: string, kind: string, member?: string): PathHop => ({ target, name, kind, member });
const report = { schema: [{ name: 'shop.orders' }], database_kinds: ['mysql'] } as unknown as ViewData;
const path: ImpactPath = {
  key: 'route', changeKey: '', symbolIds: [], names: [], label: '',
  hops: [
    hop('class:ts:web/OrderPage.tsx', '/orders', 'entry', 'OrderPage'),
    hop('class:cs:Shop.OrderController', 'PUT /orders/{id}', 'requests', 'Update'),
    hop('class:cs:Shop.OrderService', 'UpdateAsync', 'calls', 'UpdateAsync'),
    hop('class:cs:Shop.OrderRepository', 'SaveAsync', 'calls', 'SaveAsync'),
    hop('table:shop.orders', 'shop.orders', 'writes'),
  ],
};
const describeColumns = (expanded: ReadonlySet<string>) => buildRouteColumns([path], report, expanded).groups.map((group) => `${group.label}: ${group.children.length}`);

describe('功能：入口清單和路線', () => {
  describe('規則：勾一條路線，照頁面、API、後端、資料由左到右排成四欄', () => {
    it('後端先收成一張卡，寫最後走到的方法、類別和「展開 2 步」，最右邊的表寫「寫入」', () => {
      const structure = buildRouteColumns([path], report, new Set());
      const via = structure.cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX));

      expect(describeColumns(new Set())).toEqual(['頁面: 1', 'API／排程: 1', '後端: 1', '資料表與外部服務: 1']);
      expect(via).toMatchObject({ title: 'SaveAsync', detail: 'OrderRepository', stepToggle: '展開 2 步' });
      expect(via).toMatchObject({ kindIcon: 'method', detailKind: 'class' });
      expect(structure.cards.find((card) => card.kind === 'table')?.detail).toBe('寫入');
      expect(structure.edges.map((edge) => `${edge.source.split(':')[0]}>${edge.target.split(':')[0]}`)).toEqual(['route-page>route-api', 'route-api>route-via', 'route-via>route-end']);
      expect(structure.edges.every((edge) => edge.affected === true && edge.focused)).toBe(true);
    });

    it('API 或排程自己就是起點，就沒有頁面那一欄', () => {
      const apiOnly: ImpactPath = { ...path, hops: (path.hops ?? []).slice(1).map((step, index) => (index === 0 ? { ...step, kind: 'entry' } : step)) };

      expect(buildRouteColumns([apiOnly], report, new Set()).groups.map((group) => group.label)).toEqual(['API／排程', '後端', '資料表與外部服務']);
    });
  });

  describe('規則：後端中間的步驟可以展開看，再點一次收起來', () => {
    it('展開後第一張寫「經過 2 步」，後面照順序接 `UpdateAsync`、`SaveAsync`', () => {
      const viaId = buildRouteColumns([path], report, new Set()).cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX))?.id ?? '';
      const structure = buildRouteColumns([path], report, new Set([viaId]));

      expect(describeColumns(new Set([viaId]))).toEqual(['頁面: 1', 'API／排程: 1', '後端: 3', '資料表與外部服務: 1']);
      expect(structure.cards.filter((card) => card.id.startsWith('route-hop:')).map((card) => card.title)).toEqual(['UpdateAsync', 'SaveAsync']);
      expect(structure.cards.find((card) => card.id === viaId)).toMatchObject({ title: '經過 2 步', stepToggle: '收合', expanded: true });
      expect(structure.edges.map((edge) => `${edge.source.split(':')[0]}>${edge.target.split(':')[0]}`)).toEqual(['route-page>route-api', 'route-api>route-via', 'route-via>route-hop', 'route-hop>route-hop', 'route-hop>route-end']);
    });
  });

  describe('規則：路線最後的表寫出是寫入還是讀取', () => {
    it('經過 EF Core 的 `DbSet` 走到表，寫入的寫「寫入」，只讀的寫「讀取」', () => {
      const mapped = (writesEnd: boolean): ImpactPath => ({
        ...path, writesEnd,
        hops: [...(path.hops ?? []).slice(0, 3), hop('class:cs:Shop.ShopDbContext', 'Orders', 'reads', 'Orders'), hop('table:shop.orders', 'shop.orders', 'maps')],
      });
      const closed = buildRouteColumns([mapped(true)], report, new Set());
      const via = closed.cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX));
      const open = buildRouteColumns([mapped(false)], report, new Set([via?.id ?? '']));

      expect(via).toMatchObject({ title: 'Orders', detail: 'ShopDbContext', stepToggle: '展開 2 步', kindIcon: 'db-set' });
      expect(closed.cards.find((card) => card.kind === 'table')?.detail).toBe('寫入');
      expect(open.cards.find((card) => card.kind === 'table')?.detail).toBe('讀取');
      expect(open.cards.filter((card) => card.id.startsWith('route-hop:')).map((card) => card.kindIcon)).toEqual(['method', 'db-set']);
    });
  });

  describe('規則：呼叫介面時合成一張卡，寫出真正執行的類別', () => {
    it('同一個方法經過介面、實作、子類別，只畫一張，寫「FacebookAdMapping<T>（覆寫 Mapping，經過 IMapping）」', () => {
      const dispatch: ImpactPath = {
        ...path,
        hops: [
          hop('class:cs:Ads.CronScheduler', 'DoWorkAsync', 'entry', 'DoWorkAsync'),
          hop('class:cs:Ads.DataSyncScheduler', 'DoWorkAsync', 'calls', 'DoWorkAsync'),
          hop('class:cs:Ads.IMapping', 'EnsureCompleteAsync', 'calls', 'EnsureCompleteAsync'),
          hop('class:cs:Ads.Mapping', 'EnsureCompleteAsync', 'implements', 'EnsureCompleteAsync'),
          hop('class:cs:Ads.FacebookAdMapping`1', 'EnsureCompleteAsync', 'overrides', 'EnsureCompleteAsync'),
          hop('class:cs:Ads.FacebookAdMapping`1', 'GetByAdvertiserIdsAsync', 'calls', 'GetByAdvertiserIdsAsync'),
        ],
      };
      const viaId = buildRouteColumns([dispatch], report, new Set()).cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX))?.id ?? '';
      const cards = buildRouteColumns([dispatch], report, new Set([viaId])).cards.filter((card) => card.id.startsWith('route-hop:'));

      expect(cards.map((card) => card.title)).toEqual(['DoWorkAsync', 'EnsureCompleteAsync', 'GetByAdvertiserIdsAsync']);
      expect(cards[1]?.detail).toBe('FacebookAdMapping<T>（覆寫 Mapping，經過 IMapping）');
      expect(cards.map((card) => [card.kindIcon, card.detailKind])).toEqual([['method', 'class'], ['method', 'class'], ['method', 'class']]);
      expect(findRouteDetailTarget(cards[1] ?? {})).toBe('cs:Ads.FacebookAdMapping`1#EnsureCompleteAsync');
    });

    it('直接實作介面的寫「UserCache（實作 IUserCache）」，一般呼叫寫「經過」', () => {
      expect(describeRunningClass([hop('class:cs:A.IUserCache', 'Get', 'calls', 'Get'), hop('class:cs:A.UserCache', 'Get', 'implements', 'Get')])).toBe('UserCache（實作 IUserCache）');
      expect(describeRunningClass([hop('class:cs:A.CronScheduler', 'Run', 'calls', 'Run'), hop('class:cs:A.DataSync', 'Run', 'calls', 'Run')])).toBe('DataSync（經過 CronScheduler）');
      expect(describeRunningClass([hop('class:cs:A.Only', 'Run', 'calls', 'Run')])).toBe('Only');
    });
  });

  describe('規則：路線上每張卡都打得開細節', () => {
    it('API 卡打開那支 API 的方法，資料表卡打開那張表', () => {
      const structure = buildRouteColumns([path], report, new Set());
      const api = structure.cards.find((card) => card.id.startsWith('route-api:'));
      const table = structure.cards.find((card) => card.kind === 'table');

      expect(findRouteDetailTarget(api ?? {})).toBe('cs:Shop.OrderController#Update');
      expect(findRouteDetailTarget(table ?? {})).toBe('table:shop.orders');
      expect(findRouteDetailTarget({})).toBeUndefined();
    });
  });
});
