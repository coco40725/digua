import { describe, expect, it } from 'vitest';
import type { ImpactReport } from './report-model';
import type { ReviewChange } from './review-changes';
import type { ImpactPath } from './review-units';
import { listChangeTones, listReviewExpansion, filterReport } from './review-map';

const SERVICE = 'cs:Ims.Api:M:Ims.Api.Orders.OrderService.Load(System.Int32)';
const DB_SET = 'cs:Ims.Data:P:Ims.Data.ShopDbContext.Orders';

const report = {
  graph: { nodes: [{ id: SERVICE, name: 'OrderService.Load', layer: 'backend' }], edges: [] },
  system_map: {
    projects: [
      { name: 'Ims.Api', path: 'api', region: 'backend', modules: [{ name: 'Ims.Api.Orders', classes: [
        { key: 'cs:Ims.Api.Orders.OrderService', name: 'OrderService', path: 'api/OrderService.cs', members: ['Load', 'Save'], uses: [{ target: 'class:cs:Ims.Data.ShopDbContext', kind: 'reads', member: 'Load', target_member: 'Orders' }, { target: 'class:cs:Ims.Api.Orders.AuditLog', kind: 'calls', member: 'Save' }] },
        { key: 'cs:Ims.Api.Orders.AuditLog', name: 'AuditLog', path: 'api/AuditLog.cs', members: ['Write'] },
      ] }] },
      { name: 'Ims.Data', path: 'data', region: 'backend', modules: [{ name: 'Ims.Data', classes: [
        { key: 'cs:Ims.Data.ShopDbContext', name: 'ShopDbContext', path: 'data/ShopDbContext.cs', members: ['Orders', 'Items'], uses: [{ target: 'table:orders', kind: 'maps', member: 'Orders' }, { target: 'table:items', kind: 'maps', member: 'Items' }] },
      ] }] },
    ],
    links: [],
  },
  schema: [{ name: 'orders' }, { name: 'items' }],
  tables: [{ table: 'orders', operations: ['SELECT'] }],
  external_calls: [],
} as unknown as ImpactReport;

const path = { key: 'p', symbolIds: [SERVICE], edges: [{ from: SERVICE, to: DB_SET, kind: 'reads' }, { from: DB_SET, to: 'table:orders', kind: 'maps' }] } as unknown as ImpactPath;

describe('filterReport', () => {
  it('系統地圖只留路徑碰到的類別和資料表，用到的線也只留兩端都在的', () => {
    const narrowed = filterReport(report, [path]);
    const classes = (narrowed.system_map?.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes));

    expect(classes.map((cls) => cls.key)).toEqual(['cs:Ims.Api.Orders.OrderService', 'cs:Ims.Data.ShopDbContext']);
    expect(classes[0]?.uses?.map((use) => use.target)).toEqual(['class:cs:Ims.Data.ShopDbContext']);
    expect(classes[1]?.uses?.map((use) => use.target)).toEqual(['table:orders']);
    expect(narrowed.schema?.map((table) => table.name)).toEqual(['orders']);
  });

  it('沒有勾任何路徑時系統地圖是空的', () => {
    expect(filterReport(report, []).system_map?.projects).toEqual([]);
  });
});

describe('listChangeTones', () => {
  it('改動的方法對到系統地圖上的那一列', () => {
    const changes = [{ key: 'c', symbolIds: [SERVICE], name: 'OrderService.Load', kind: 'signature', entrypoints: [], tables: [] }] as ReviewChange[];

    expect(listChangeTones(report, changes)).toEqual(new Map([['cs:Ims.Api.Orders.OrderService#Load', 'modified']]));
  });
});

describe('listReviewExpansion', () => {
  it('資料夾和「其他」全部打開，MR 的範圍小，類別卡直接看得到', () => {
    const expansion = listReviewExpansion(filterReport(report, [path]));

    expect(expansion.has('rest:project:Ims.Api')).toBe(true);
    expect(expansion.has('rest:project:Ims.Data')).toBe(true);
  });
});
