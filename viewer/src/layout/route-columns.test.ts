import { describe, expect, it } from 'vitest';
import type { ViewData } from '../view-data/view-data';
import type { RawImpactPath as ImpactPath } from '../view-data/raw/impact-path';
import type { PathHop } from '../view-data/review-units';
import { buildRouteColumns, describeRunningClass, findRouteDetailTarget, ROUTE_VIA_PREFIX } from './route-columns';
import { formatTypeName } from '../view-data/type-names';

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

describe('勾選的路線排成四欄', () => {
  it('頁面、API、後端、資料各一欄，後端中間先收成一張「經過 N 個方法」', () => {
    const structure = buildRouteColumns([path], report, new Set());
    const via = structure.cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX));

    expect(describeColumns(new Set())).toEqual(['頁面: 1', 'API／排程: 1', '後端: 1', '資料表與外部服務: 1']);
    expect(via?.title).toBe('經過 2 個方法');
    expect(via?.kindIcon).toBeNull();
    expect(structure.cards.find((card) => card.kind === 'table')?.detail).toBe('寫入');
    expect(structure.edges.map((edge) => `${edge.source.split(':')[0]}>${edge.target.split(':')[0]}`)).toEqual(['route-page>route-api', 'route-api>route-via', 'route-via>route-end']);
    expect(structure.edges.every((edge) => edge.affected === true && edge.focused)).toBe(true);
  });

  it('展開後，中間的每個類別各一張卡，依序連起來', () => {
    const viaId = buildRouteColumns([path], report, new Set()).cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX))?.id ?? '';
    const structure = buildRouteColumns([path], report, new Set([viaId]));

    expect(describeColumns(new Set([viaId]))).toEqual(['頁面: 1', 'API／排程: 1', '後端: 2', '資料表與外部服務: 1']);
    expect(structure.cards.filter((card) => card.id.startsWith('route-hop:')).map((card) => card.title)).toEqual(['UpdateAsync', 'SaveAsync']);
  });

  it('API 或排程本身就是入口時沒有頁面欄', () => {
    const apiOnly: ImpactPath = { ...path, hops: (path.hops ?? []).slice(1).map((step, index) => (index === 0 ? { ...step, kind: 'entry' } : step)) };

    expect(buildRouteColumns([apiOnly], report, new Set()).groups.map((group) => group.label)).toEqual(['API／排程', '後端', '資料表與外部服務']);
  });

  it('同一個方法連續經過介面、實作、子類別時合成一張卡，下面寫真正執行的類別和經過的介面', () => {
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

  it('泛型類別的 `N 寫成型別參數', () => {
    expect(formatTypeName('FacebookAdMapping`1')).toBe('FacebookAdMapping<T>');
    expect(formatTypeName('Cache`2')).toBe('Cache<T1, T2>');
    expect(formatTypeName('Mapping')).toBe('Mapping');
  });

  it('細節找的是卡片背後真的方法；資料表和外部服務直接用它們自己', () => {
    const structure = buildRouteColumns([path], report, new Set());
    const api = structure.cards.find((card) => card.id.startsWith('route-api:'));
    const table = structure.cards.find((card) => card.kind === 'table');

    expect(findRouteDetailTarget(api ?? {})).toBe('cs:Shop.OrderController#Update');
    expect(findRouteDetailTarget(table ?? {})).toBe('table:shop.orders');
    expect(findRouteDetailTarget({})).toBeUndefined();
  });

  it('卡片寬度跟著標題和類別鏈長，長名字不會被切掉，短的維持 240', () => {
    const longHop = hop('class:cs:Ads.StandardReportParameterRepository', 'GetReportCampaignAdGroupFilterParametersAsync', 'calls', 'GetReportCampaignAdGroupFilterParametersAsync');
    const longPath: ImpactPath = { ...path, hops: [...(path.hops ?? []).slice(0, 2), longHop, ...(path.hops ?? []).slice(-1)] };
    const viaId = buildRouteColumns([longPath], report, new Set()).cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX))?.id ?? '';
    const cards = buildRouteColumns([longPath], report, new Set([viaId])).cards;
    const long = cards.find((card) => card.title === 'GetReportCampaignAdGroupFilterParametersAsync');
    const short = cards.find((card) => card.kind === 'table');

    expect(long?.width).toBeGreaterThan(400);
    expect(short?.width).toBe(240);
  });

  it('真正執行的類別寫出它直接實作或覆寫誰，一般呼叫寫經過', () => {
    expect(describeRunningClass([hop('class:cs:A.IUserCache', 'Get', 'calls', 'Get'), hop('class:cs:A.UserCache', 'Get', 'implements', 'Get')])).toBe('UserCache（實作 IUserCache）');
    expect(describeRunningClass([hop('class:cs:A.CronScheduler', 'Run', 'calls', 'Run'), hop('class:cs:A.DataSync', 'Run', 'calls', 'Run')])).toBe('DataSync（經過 CronScheduler）');
    expect(describeRunningClass([hop('class:cs:A.Only', 'Run', 'calls', 'Run')])).toBe('Only');
  });
});
