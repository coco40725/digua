import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import type { CatalogEntryData } from './architecture';
import { parseViewData } from './parse-view-data';
import type { RawImpactPath } from './raw/impact-path';
import type { ViewData } from './view-data';
import { buildEntryCatalog, groupCatalogSections } from './entry-catalog';

const report = parseViewData(demoText);

describe('buildEntryCatalog', () => {
  const catalog = buildEntryCatalog(report);

  it('照 ViewData 的入口清單列出整個專案的入口，跟這次 MR 改了什麼無關', () => {
    const labels = catalog.map((entry) => entry.label);

    expect(labels).toEqual(expect.arrayContaining(['/orders/:id/edit', '/orders', '/customers/:id', 'PUT /orders/{id}', 'Query.orders']));
    expect(labels).toHaveLength(report.architecture?.catalog?.length ?? 0);
  });

  it('路徑每一站換成類別＃方法的 key，標題寫最後兩站', () => {
    const [path] = catalog.find((entry) => entry.label === 'Query.customer')?.paths ?? [];

    expect(path?.symbolIds).toEqual(['class:cs:Shop.Api.Orders.ShopQuery#customer', 'class:cs:Shop.Api.Customers.CustomerService#FindAsync', 'table:shop.customers']);
    expect(path?.label).toBe(`${path?.names.at(-2) ?? ''} → shop.customers`);
    expect((path as RawImpactPath | undefined)?.hops?.map((hop) => hop.kind)).toEqual(['entry', 'calls', 'reads']);
  });

  it('分頁面、API、排程三塊；ViewData 沒給分區的入口不列', () => {
    const nested: CatalogEntryData = { key: 'graphql:Order.items', kind: 'graphql', label: 'Order.items', is_test: false, routes: [] };
    const job: CatalogEntryData = { key: 'job:Reconcile', kind: 'job', label: 'ReconcileJob.RunAsync', section: 'job', is_test: false, routes: [] };
    const architecture = report.architecture && { ...report.architecture, catalog: [...(report.architecture.catalog ?? []), nested, job] };
    const sections = groupCatalogSections(buildEntryCatalog({ ...report, architecture } as ViewData));
    const listed = sections.flatMap((section) => section.entries.map((entry) => entry.label));

    expect(sections.map((section) => section.label)).toEqual(['頁面', 'API', '排程']);
    expect(listed).toEqual(expect.arrayContaining(['PUT /orders/{id}', 'Query.orders', 'Mutation.updateOrder', 'ReconcileJob.RunAsync']));
    expect(listed).not.toContain('Order.items');
  });
});
