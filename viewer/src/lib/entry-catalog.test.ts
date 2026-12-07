import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildEntryCatalog, countCatalog, filterCatalog, groupCatalogSections } from './entry-catalog';
import { walkEntrypoint } from './entry-walk';
import { parseReport } from './parse-report';
import type { SystemEntrypoint, SystemMap } from './report-model';
import { mergeSignatureChanges } from './review-changes';
import { buildReviewUnits } from './review-units';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
const changes = mergeSignatureChanges(report);
const units = buildReviewUnits(report, changes);
const systemMap = report.system_map as SystemMap;
const findEntry = (label: string) => systemMap.entrypoints?.find((entry) => entry.label === label) as SystemEntrypoint;

describe('walkEntrypoint', () => {
  it('從入口的方法沿著 target_member 往下走，每個終點（表、外部服務、最後一個方法）一條路徑', () => {
    const walked = walkEntrypoint(systemMap, findEntry('/orders'));

    expect(walked.paths.map((path) => path.names.join(' → '))).toEqual([
      'OrdersPage → OrderList → useOrders → ORDERS → ShopQuery.orders → OrderService.ListAsync → IOrderRepository.ListAsync → OrderRepository.ListAsync → shop.orders',
    ]);
    expect(walked.total).toBe(1);
  });

  it('路徑每一站記下類別、方法和抵達的方式，畫線時接得到方法那一列', () => {
    const [path] = walkEntrypoint(systemMap, findEntry('Query.customer')).paths;

    expect(path?.hops?.map((hop) => [hop.target, hop.member, hop.kind])).toEqual([
      ['class:cs:Shop.Api.Orders.ShopQuery', 'customer', 'entry'],
      ['class:cs:Shop.Api.Customers.CustomerService', 'FindAsync', 'calls'],
      ['table:shop.customers', undefined, 'reads'],
    ]);
  });

  it('有循環也會停下來，深度和條數都有上限', () => {
    const looped: SystemMap = {
      links: [],
      projects: [{
        name: 'Loop', path: 'Loop.csproj', region: 'backend',
        modules: [{
          name: 'Loop', classes: [
            { key: 'cs:A', name: 'A', path: 'A.cs', members: ['Run'], uses: [{ target: 'class:cs:B', kind: 'calls', member: 'Run', target_member: 'Go' }, { target: 'table:t1', kind: 'reads', member: 'Run' }] },
            { key: 'cs:B', name: 'B', path: 'B.cs', members: ['Go'], uses: [{ target: 'class:cs:A', kind: 'calls', member: 'Go', target_member: 'Run' }, { target: 'table:t2', kind: 'writes', member: 'Go' }] },
          ],
        }],
      }],
    };
    const entry: SystemEntrypoint = { id: 'job:A.Run', kind: 'job', label: 'A.Run', class: 'cs:A', member: 'Run' };
    const walked = walkEntrypoint(looped, entry);

    expect(walked.paths.map((path) => path.names.join(' → '))).toEqual(['A.Run → B.Go → A.Run', 'A.Run → B.Go → t2', 'A.Run → t1']);
    expect(walkEntrypoint(looped, entry, { depth: 10, paths: 1 })).toMatchObject({ total: 3 });
    expect(walkEntrypoint(looped, entry, { depth: 10, paths: 1 }).paths).toHaveLength(1);
  });
});

describe('buildEntryCatalog', () => {
  const catalog = buildEntryCatalog(report, units);

  it('列出整個專案的入口，分成有改到、沒改到', () => {
    const touched = filterCatalog(catalog, 'touched').map((entry) => entry.label);
    const untouched = filterCatalog(catalog, 'untouched').map((entry) => entry.label);

    expect(touched).toEqual(expect.arrayContaining(['/orders/:id/edit', '/checkout', '/*', 'PUT /orders/{id}', 'POST /checkout', 'Query.order', 'Mutation.updateOrder']));
    expect(untouched.sort()).toEqual(['/customers/:id', '/orders', 'Query.customer', 'Query.orders', 'ReconcileJob.RunAsync']);
    expect(countCatalog(catalog)).toEqual({ touched: touched.length, untouched: 5, all: catalog.length });
  });

  it('有改到的入口用報告上的路徑；沒改到的用 uses 走出來的', () => {
    const edit = catalog.find((entry) => entry.label === '/orders/:id/edit');
    const job = catalog.find((entry) => entry.label === 'ReconcileJob.RunAsync');

    expect(edit?.paths).toEqual(units.page.find((unit) => unit.title === '/orders/:id/edit')?.paths);
    expect(job?.paths.map((path) => path.names.at(-1)).sort()).toEqual(['payment-gateway', 'shop.orders', 'shop.payments']);
  });

  it('依種類分成頁面、API、GraphQL、排程', () => {
    expect(groupCatalogSections(catalog).map((section) => section.label)).toEqual(['頁面', 'API', 'GraphQL', '排程']);
  });
});
