import { describe, expect, it } from 'vitest';
import { createViewData } from '../test/view-data-fixtures';
import { listNumberedIds } from './numbered-ids';
import { createFirstPlace, type Place, type PlaceRules } from './place';
import { decodePlace, formatPlaceRoute, isSamePlace } from './place-route';
import { buildPlaceNumbers } from './place-rules';

const ODD_SCOPE = 'backend:Shop Api/訂單 #1?/List<T>';
const ODD_CLASS = 'class:cs:Shop.Api.訂單.Odd Name#?<T>';
const NUMBERS = {
  units: listNumberedIds(['page:/orders', 'page:/cart', 'api:GET /orders']),
  spots: listNumberedIds(['backend:Shop.Api', 'backend:Shop.Api/Orders', ODD_SCOPE, 'cs:Shop.Orders', 'database']),
  targets: listNumberedIds(['class:cs:Shop.Orders', 'table:shop.orders', 'cs:Shop.Orders#Save', ODD_CLASS]),
  paths: listNumberedIds(['route-1', 'route-2']),
  tables: listNumberedIds(['shop.orders', 'shop.order_audit']),
  report: 'abc1234',
};
const RULES: PlaceRules = {
  modes: ['review', 'architecture'],
  kinds: ['page', 'api'],
  units: { page: new Set(['page:/orders', 'page:/cart']), api: new Set(['api:GET /orders']) },
  firstUnits: { page: 'page:/orders', api: 'api:GET /orders' },
  scopes: new Set(['backend:Shop.Api', 'backend:Shop.Api/Orders', ODD_SCOPE]),
  denseScopes: new Set<string>(),
  numbers: NUMBERS,
};

const first = createFirstPlace(RULES);

function placeAt(change: Partial<Place['architecture']>): Place {
  return { ...first, mode: 'architecture', architecture: { ...first.architecture, ...change } };
}

function decodeAt(path: string, query: Record<string, string | string[] | null> = {}, fallback: Place = first): Place {
  return decodePlace(path, { report: NUMBERS.report, ...query }, fallback, NUMBERS);
}

describe('不是規則：格式契約', () => {
  it('數字是照字元碼排序後的位置，跟 ViewData 裡的順序無關', () => {
    expect(listNumberedIds(['b', 'a', 'B', 'a']).keys).toEqual(['B', 'a', 'b']);
  });

  it('起點沒寫方向時當成兩邊都追', () => {
    const number = String(NUMBERS.targets.numbers.get('class:cs:Shop.Orders'));

    expect([...decodeAt('/architecture/dependencies', { start: number }).architecture.starts]).toEqual([['class:cs:Shop.Orders', 'both']]);
  });

  it('同一份 ViewData 編出來的號碼一樣；起點包含類別、方法、資料表和外部服務', () => {
    const report = createViewData({
      cards: [{ key: 'table:shop.orders', kind: 'table', title: 'shop.orders', region: 'database' }, { key: 'external:Redis', kind: 'external', title: 'Redis', region: 'external' }],
      architecture: {
        map: { projects: [] },
        groups: [],
        dependencies: { units: [{ id: 'backend:Shop.Api', name: 'Shop.Api', kind: 'project', region: 'backend', class_count: 0 }], externals: [{ id: 'database', kind: 'database', name: 'database', members: [], count: 1 }], levels: [] },
      },
    });
    const units = { page: [], api: [] };

    expect(buildPlaceNumbers(report, units)).toEqual(buildPlaceNumbers(report, units));
    expect(buildPlaceNumbers(report, units).targets.keys).toEqual(['external:Redis', 'table:shop.orders']);
    expect(buildPlaceNumbers(report, units).spots.keys).toEqual(['backend:Shop.Api', 'database']);
    expect(buildPlaceNumbers(report, units).tables.keys).toEqual(['shop.orders']);
  });

  it('不認得的值丟掉', () => {
    expect(decodeAt('/architecture/dependencies', { matrix: '9' }).architecture.layout).toBeUndefined();
    expect(decodeAt('/architecture/dependencies', { matrix: '1' }).architecture.layout).toBeUndefined();
  });
});

describe('不是規則：計算細節', () => {
  it('只看目前模式那一邊：另一個模式記著的東西不同，還是同一個位置', () => {
    const elsewhere = { ...first, architecture: { ...first.architecture, scope: 'backend:Shop.Api' } };

    expect(isSamePlace(first, elsewhere, NUMBERS)).toBe(true);
  });

  it('起點的方向不同、標出的卡不同，就是不同位置', () => {
    const both = placeAt({ starts: new Map([['class:cs:Shop.Orders', 'both']]) });
    const down = placeAt({ starts: new Map([['class:cs:Shop.Orders', 'down']]) });

    expect(isSamePlace(both, down, NUMBERS)).toBe(false);
    expect(isSamePlace(placeAt({ card: 'database' }), placeAt({}), NUMBERS)).toBe(false);
  });

  it('網址的 query 順序、單值或陣列寫法都不影響比對', () => {
    expect(formatPlaceRoute('/architecture/dependencies', { start: ['1.both'], path: '2' })).toBe(formatPlaceRoute('/architecture/dependencies', { path: '2', start: '1.both' }));
  });
});
