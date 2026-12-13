import { describe, expect, it } from 'vitest';
import type { DependencyMap } from '../view-data/architecture';
import type { FileClass } from '../view-data/file-cards';
import { findDependencySpot, findFolderDependencyScope } from './dependency-spot';
import type { TreeFolder } from './file-tree';

const MAP: DependencyMap = {
  units: [
    { id: 'backend:Shop.Api', name: 'Shop.Api', kind: 'project', region: 'backend', class_count: 1 },
    { id: 'backend:Shop.Api/Orders', name: 'Orders', kind: 'namespace', region: 'backend', parent: 'backend:Shop.Api', class_count: 1 },
    { id: 'cs:Shop.Api.Orders.OrderService', name: 'OrderService', kind: 'class', region: 'backend', parent: 'backend:Shop.Api/Orders', class_count: 0 },
    { id: 'frontend:components', name: 'components', kind: 'folder', region: 'frontend', class_count: 1 },
    { id: 'frontend:components/common', name: 'common', kind: 'folder', region: 'frontend', parent: 'frontend:components', class_count: 1 },
    { id: 'ts:src/components/common/Button.tsx', name: 'Button.tsx', kind: 'class', region: 'frontend', parent: 'frontend:components/common', class_count: 0 },
    { id: 'frontend:orders', name: 'orders', kind: 'folder', region: 'frontend', class_count: 1 },
    { id: 'ts:src/orders/OrderPage.tsx', name: 'OrderPage.tsx', kind: 'class', region: 'frontend', parent: 'frontend:orders', class_count: 0 },
  ],
  externals: [{ id: 'other', kind: 'other', name: 'other', members: ['Kafka'], count: 2 }],
  levels: [
    { scope: 'backend:Shop.Api', units: [], edges: [] },
    { scope: 'backend:Shop.Api/Orders', units: [], edges: [] },
    { scope: 'frontend:components', units: [], edges: [] },
    { scope: 'frontend:components/common', units: [], edges: [] },
    { scope: 'frontend:orders', units: [], edges: [] },
  ],
  service_groups: { 'external:Kafka orders': 'other' },
};

const FILE_CLASSES: ReadonlyMap<string, readonly FileClass[]> = new Map([
  ['backend/Shop.Api/Orders/OrderService.cs', [{ classKey: 'cs:Shop.Api.Orders.OrderService' }]],
  ['frontend/src/components/common/Button.tsx', [{ classKey: 'ts:src/components/common/Button.tsx' }]],
  ['frontend/src/orders/OrderPage.tsx', [{ classKey: 'ts:src/orders/OrderPage.tsx' }]],
]);

describe('一張卡在相依地圖的哪一層', () => {
  it('類別、類別的方法都跳到列著那個類別的那一層，標出類別', () => {
    const spot = { scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Api.Orders.OrderService' };

    expect(findDependencySpot(MAP, 'class:cs:Shop.Api.Orders.OrderService')).toEqual(spot);
    expect(findDependencySpot(MAP, 'cs:Shop.Api.Orders.OrderService#UpdateAsync')).toEqual(spot);
    expect(findDependencySpot(MAP, 'cs:Shop.Api.Orders.OrderService')).toEqual(spot);
  });

  it('專案、namespace 跳到它上面那一層', () => {
    expect(findDependencySpot(MAP, 'backend:Shop.Api')).toEqual({ scope: null, card: 'backend:Shop.Api' });
  });

  it('資料表打開結構圖；外部服務照 core 給的對照找群組，併進「其他」的也找得到', () => {
    expect(findDependencySpot(MAP, 'table:shop.orders')).toEqual({ table: 'shop.orders' });
    expect(findDependencySpot(MAP, 'external:Kafka orders')).toEqual({ scope: null, card: 'other' });
  });

  it('地圖上沒有的（測試類別、沒對照的服務）找不到', () => {
    expect(findDependencySpot(MAP, 'class:cs:Shop.Tests.OrderTests')).toBeUndefined();
    expect(findDependencySpot(MAP, 'external:Unknown')).toBeUndefined();
    expect(findDependencySpot(undefined, 'class:cs:Shop.Api.Orders.OrderService')).toBeUndefined();
  });
});

describe('檔案樹的資料夾對到相依地圖的哪一層', () => {
  it('後端專案根資料夾直接對到專案層，底下子資料夾對到 namespace 層', () => {
    const ordersFolder: TreeFolder = {
      key: 'project:Shop.Api/Orders',
      name: 'Orders',
      folders: [],
      files: [{ path: 'backend/Shop.Api/Orders/OrderService.cs', name: 'OrderService.cs' }],
      changedCount: 0,
    };
    const projectFolder: TreeFolder = {
      key: 'project:Shop.Api',
      name: 'Shop.Api',
      folders: [ordersFolder],
      files: [],
      changedCount: 0,
    };

    expect(findFolderDependencyScope(MAP, projectFolder, FILE_CLASSES, true)).toBe('backend:Shop.Api');
    expect(findFolderDependencyScope(MAP, ordersFolder, FILE_CLASSES, false)).toBe('backend:Shop.Api/Orders');
  });

  it('前端跨多個第一層資料夾的專案根回傳 undefined，單一資料夾與子資料夾各自對到對應層', () => {
    const commonFolder: TreeFolder = {
      key: 'project:frontend/src/components/common',
      name: 'common',
      folders: [],
      files: [{ path: 'frontend/src/components/common/Button.tsx', name: 'Button.tsx' }],
      changedCount: 0,
    };
    const ordersFolder: TreeFolder = {
      key: 'project:frontend/src/orders',
      name: 'orders',
      folders: [],
      files: [{ path: 'frontend/src/orders/OrderPage.tsx', name: 'OrderPage.tsx' }],
      changedCount: 0,
    };
    const frontendRoot: TreeFolder = {
      key: 'project:frontend',
      name: 'frontend',
      folders: [commonFolder, ordersFolder],
      files: [],
      changedCount: 0,
    };

    expect(findFolderDependencyScope(MAP, frontendRoot, FILE_CLASSES, true)).toBeUndefined();
    expect(findFolderDependencyScope(MAP, commonFolder, FILE_CLASSES, false)).toBe('frontend:components/common');
    expect(findFolderDependencyScope(MAP, ordersFolder, FILE_CLASSES, false)).toBe('frontend:orders');
  });
});
