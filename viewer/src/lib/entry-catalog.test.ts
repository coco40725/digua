import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildEntryCatalog, groupCatalogSections } from './entry-catalog';
import { walkEntrypoint } from './entry-walk';
import { parseReport } from './parse-report';
import type { ImpactReport, SystemEntrypoint, SystemMap } from './report-model';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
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
  const catalog = buildEntryCatalog(report);

  it('列出整個專案的入口，跟這次 MR 改了什麼無關', () => {
    const labels = catalog.map((entry) => entry.label);

    expect(labels).toEqual(expect.arrayContaining(['/orders/:id/edit', '/orders', '/customers/:id', 'PUT /orders/{id}', 'Query.orders', 'ReconcileJob.RunAsync']));
    expect(labels).toHaveLength(systemMap.entrypoints?.length ?? 0);
  });

  it('每個入口的路徑都是沿著 uses 往下走出來的', () => {
    const job = catalog.find((entry) => entry.label === 'ReconcileJob.RunAsync');

    expect(job?.paths.map((path) => path.names.at(-1)).sort()).toEqual(['payment-gateway', 'shop.orders', 'shop.payments']);
    expect(catalog.every((entry) => entry.paths.every((path) => path.hops !== undefined))).toBe(true);
  });

  it('只分頁面和 API 兩塊：GraphQL 的 Query／Mutation 算 API，排程與型別底下的內部欄位不列', () => {
    const nestedField = { id: 'graphql:Order.items', kind: 'graphql', label: 'Order.items', class: 'cs:Shop.Api.GraphQL.OrderType', member: 'Items' };
    const withNestedField = { ...report, system_map: { ...systemMap, entrypoints: [...(systemMap.entrypoints ?? []), nestedField] } } as ImpactReport;
    const sections = groupCatalogSections(buildEntryCatalog(withNestedField));
    const listed = sections.flatMap((section) => section.entries.map((entry) => entry.label));

    expect(sections.map((section) => section.label)).toEqual(['頁面', 'API']);
    expect(listed).toEqual(expect.arrayContaining(['PUT /orders/{id}', 'Query.orders', 'Mutation.updateOrder']));
    expect(listed).not.toContain('ReconcileJob.RunAsync');
    expect(listed).not.toContain('Order.items');
  });
});
