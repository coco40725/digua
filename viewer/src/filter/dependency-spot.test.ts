import { describe, expect, it } from 'vitest';
import type { DependencyMap } from '../view-data/architecture';
import { findDependencySpot } from './dependency-spot';

const MAP: DependencyMap = {
  units: [
    { id: 'backend:Shop.Api', name: 'Shop.Api', kind: 'project', region: 'backend', class_count: 1 },
    { id: 'backend:Shop.Api/Orders', name: 'Orders', kind: 'namespace', region: 'backend', parent: 'backend:Shop.Api', class_count: 1 },
    { id: 'cs:Shop.Api.Orders.OrderService', name: 'OrderService', kind: 'class', region: 'backend', parent: 'backend:Shop.Api/Orders', class_count: 0 },
  ],
  externals: [{ id: 'other', kind: 'other', name: 'other', members: ['Kafka'], count: 2 }],
  levels: [],
  service_groups: { 'external:Kafka orders': 'other' },
};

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
