import { describe, expect, it } from 'vitest';
import type { ViewData } from '../view-data/view-data';
import type { RawImpactPath as ImpactPath } from '../view-data/raw/impact-path';
import type { PathHop } from '../view-data/review-units';
import { buildRouteColumns, ROUTE_VIA_PREFIX } from './route-columns';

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

describe('不是規則：計算細節', () => {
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
});
