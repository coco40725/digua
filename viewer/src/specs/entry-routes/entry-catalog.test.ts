import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import type { CatalogEntryData } from '../../view-data/architecture';
import { parseViewData } from '../../view-data/parse-view-data';
import type { ViewData } from '../../view-data/view-data';
import { buildEntryCatalog, groupCatalogSections } from '../../view-data/entry-catalog';

const report = parseViewData(demoText);

const catalog = buildEntryCatalog(report);

describe('功能：入口清單和路線', () => {
  describe('規則：列出整個專案的入口，分頁面、API、排程三塊', () => {
    it('沒改到的入口也列，跟這次 MR 無關', () => {
      const labels = catalog.map((entry) => entry.label);

      expect(labels).toEqual(expect.arrayContaining(['/orders/:id/edit', '/orders', '/customers/:id', 'PUT /orders/{id}', 'Query.orders']));
      expect(labels).toHaveLength(report.architecture?.catalog?.length ?? 0);
    });

    it('三塊分開列，判斷不出是哪一塊的不列', () => {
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
});
