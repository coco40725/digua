import { describe, expect, it } from 'vitest';
import type { ImpactReport } from './report-model';
import type { ImpactPath, PathHop } from './review-units';
import { buildRouteColumns, ROUTE_VIA_PREFIX } from './route-columns';

const hop = (target: string, name: string, kind: string, member?: string): PathHop => ({ target, name, kind, member });
const report = { schema: [{ name: 'shop.orders' }], database_kinds: ['mysql'] } as unknown as ImpactReport;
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
  it('頁面、API、後端、資料各一欄，後端中間先收成一張「經過 N 個類別」', () => {
    const structure = buildRouteColumns([path], report, new Set());
    const via = structure.cards.find((card) => card.id.startsWith(ROUTE_VIA_PREFIX));

    expect(describeColumns(new Set())).toEqual(['頁面: 1', 'API／排程: 1', '後端: 1', '資料表與外部服務: 1']);
    expect(via?.title).toBe('經過 2 個類別');
    expect(structure.cards.find((card) => card.kind === 'table')?.detail).toBe('寫入');
    expect(structure.edges.map((edge) => `${edge.source.split(':')[0]}>${edge.target.split(':')[0]}`)).toEqual(['route-page>route-api', 'route-api>route-via', 'route-via>route-end']);
    expect(structure.edges.every((edge) => edge.affected === true)).toBe(true);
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
});
