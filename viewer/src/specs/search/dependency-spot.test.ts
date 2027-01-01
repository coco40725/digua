import { describe, expect, it } from 'vitest';
import type { DependencyMap } from '../../view-data/architecture';
import type { FileClass } from '../../view-data/file-cards';
import { findDependencySpot, findFolderDependencyScope } from '../../filter/dependency-spot';
import type { TreeFolder } from '../../filter/file-tree';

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

describe('功能：搜尋', () => {
  describe('規則：選了搜尋結果，相依地圖跳到那一層並標出那張卡', () => {
    it('選方法，標出它的類別', () => {
      const spot = { scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Api.Orders.OrderService' };

      expect(findDependencySpot(MAP, 'class:cs:Shop.Api.Orders.OrderService')).toEqual(spot);
      expect(findDependencySpot(MAP, 'cs:Shop.Api.Orders.OrderService#UpdateAsync')).toEqual(spot);
      expect(findDependencySpot(MAP, 'cs:Shop.Api.Orders.OrderService')).toEqual(spot);
    });

    it('選專案或 namespace，跳到它上面那一層', () => {
      expect(findDependencySpot(MAP, 'backend:Shop.Api')).toEqual({ scope: null, card: 'backend:Shop.Api' });
    });

    it('測試類別這種地圖上沒有的，不會跳', () => {
      expect(findDependencySpot(MAP, 'class:cs:Shop.Tests.OrderTests')).toBeUndefined();
      expect(findDependencySpot(MAP, 'external:Unknown')).toBeUndefined();
      expect(findDependencySpot(undefined, 'class:cs:Shop.Api.Orders.OrderService')).toBeUndefined();
    });
  });

  describe('規則：選了資料表打開表結構，選了外部服務跳到它的群組', () => {
    it('併進「其他」的外部服務也找得到', () => {
      expect(findDependencySpot(MAP, 'table:shop.orders')).toEqual({ table: 'shop.orders' });
      expect(findDependencySpot(MAP, 'external:Kafka orders')).toEqual({ scope: null, card: 'other' });
    });
  });

  describe('規則：從檔案樹點資料夾，相依地圖跳到對應的那一層', () => {
    it('後端專案的資料夾跳到專案，子資料夾跳到 namespace', () => {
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

    it('前端單一資料夾跳到對應的層；底下分散成好幾組的不跳', () => {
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
});
