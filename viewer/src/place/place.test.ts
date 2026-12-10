import { describe, expect, it } from 'vitest';
import { createFirstPlace, normalizePlace, type Place, type PlaceRules } from './place';
import { decodePlace, encodePlace, formatPlaceRoute, isSamePlace } from './place-route';

const RULES: PlaceRules = {
  modes: ['review', 'architecture'],
  kinds: ['page', 'api'],
  maps: ['dependencies', 'system'],
  units: { page: new Set(['page:/orders', 'page:/cart']), api: new Set(['api:GET /orders']) },
  firstUnits: { page: 'page:/orders', api: 'api:GET /orders' },
  scopes: new Set(['project:Shop.Api', 'folder:Shop.Api/Orders']),
};

const first = createFirstPlace(RULES);

function placeAt(change: Partial<Place['architecture']>): Place {
  return { ...first, mode: 'architecture', architecture: { ...first.architecture, ...change } };
}

function roundTrip(place: Place): Place {
  const route = encodePlace(place);

  return decodePlace(route.path, route.query, first);
}

describe('第一個位置', () => {
  it('照規則挑第一個模式、單元種類、地圖，單元選第一個', () => {
    expect(first.mode).toBe('review');
    expect(first.review).toEqual({ kind: 'page', unit: 'page:/orders' });
    expect(first.architecture.map).toBe('dependencies');
    expect(first.architecture.scope).toBeNull();
  });

  it('只看架構的報告直接停在系統架構', () => {
    expect(createFirstPlace({ ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
  });
});

describe('網址和位置互換', () => {
  it('MR 審查寫成 /review/種類，選的入口放 unit', () => {
    expect(encodePlace(first)).toEqual({ path: '/review/page', query: { unit: 'page:/orders' } });
  });

  it('相依地圖的層、局部圖的起點和方向、路線、agent 聚焦、資料表結構都寫進網址，讀回來一樣', () => {
    const place: Place = {
      ...placeAt({ scope: 'folder:Shop.Api/Orders', starts: new Map([['class:cs:Shop.Orders', 'both'], ['table:shop.orders', 'up']]), paths: new Set(['route-1']), agent: 'order-audit' }),
      schema: { table: 'shop.orders' },
    };
    const route = encodePlace(place);

    expect(route.path).toBe('/architecture/dependencies/folder:Shop.Api/Orders');
    expect(route.query).toEqual({ start: ['both:class:cs:Shop.Orders', 'up:table:shop.orders'], path: ['route-1'], agent: 'order-audit', schema: 'shop.orders' });
    expect(isSamePlace(roundTrip(place), place)).toBe(true);
    expect([...roundTrip(place).architecture.starts]).toEqual([['class:cs:Shop.Orders', 'both'], ['table:shop.orders', 'up']]);
  });

  it('相依地圖的層寫在路徑裡，帶 ? 或 # 的名字照樣讀得回來', () => {
    const place = placeAt({ scope: 'folder:Shop.Api/Odd?#Name' });
    const route = encodePlace(place);

    expect(route.path).toBe('/architecture/dependencies/folder:Shop.Api/Odd%3F%23Name');
    expect(roundTrip(place).architecture.scope).toBe('folder:Shop.Api/Odd?#Name');
    expect(decodePlace('/architecture/system', {}, first).architecture.scope).toBeNull();
  });

  it('打開全部資料表結構時 schema 是空字串，網址只寫 ?schema 也算打開', () => {
    const place = { ...first, schema: {} };

    expect(encodePlace(place).query.schema).toBe('');
    expect(decodePlace('/review/page', { schema: null }, first).schema).toEqual({});
    expect(decodePlace('/review/page', {}, first).schema).toBeUndefined();
  });

  it('起點沒寫方向時當成兩邊都追', () => {
    expect([...decodePlace('/architecture/system', { start: 'class:cs:Shop.Orders' }, first).architecture.starts]).toEqual([['class:cs:Shop.Orders', 'both']]);
  });

  it('看不懂的網址回到備用的位置，模式另一邊的狀態也從備用的位置來', () => {
    const fallback = placeAt({ scope: 'project:Shop.Api' });

    expect(decodePlace('/', {}, fallback)).toEqual(fallback);
    expect(decodePlace('/review/nothing', {}, fallback).mode).toBe('architecture');
    expect(decodePlace('/review/api', {}, fallback).architecture.scope).toBe('project:Shop.Api');
  });
});

describe('同一個位置', () => {
  it('只看目前模式那一邊：另一個模式記著的東西不同，還是同一個位置', () => {
    const elsewhere = { ...first, architecture: { ...first.architecture, scope: 'project:Shop.Api' } };

    expect(isSamePlace(first, elsewhere)).toBe(true);
  });

  it('起點的方向不同就是不同位置', () => {
    const both = placeAt({ starts: new Map([['class:a', 'both']]) });
    const down = placeAt({ starts: new Map([['class:a', 'down']]) });

    expect(isSamePlace(both, down)).toBe(false);
  });

  it('網址的 query 順序、單值或陣列寫法都不影響比對', () => {
    expect(formatPlaceRoute('/architecture/system', { start: ['both:a'], path: 'b' })).toBe(formatPlaceRoute('/architecture/system', { path: 'b', start: 'both:a' }));
    expect(formatPlaceRoute('/architecture/dependencies/a%3Fb', {})).toBe(formatPlaceRoute('/architecture/dependencies/a?b', {}));
  });
});

describe('網址對不上報告時修正', () => {
  it('不存在的入口換成那個種類的第一個入口，種類換了也一樣', () => {
    expect(normalizePlace({ ...first, review: { kind: 'page', unit: 'page:/gone' } }, RULES).review.unit).toBe('page:/orders');
    expect(normalizePlace({ ...first, review: { kind: 'api', unit: 'page:/orders' } }, RULES).review.unit).toBe('api:GET /orders');
  });

  it('不存在的層回到最上層；沒有相依地圖的報告只能看系統地圖', () => {
    expect(normalizePlace(placeAt({ scope: 'folder:gone' }), RULES).architecture.scope).toBeNull();
    expect(normalizePlace(placeAt({ map: 'dependencies' }), { ...RULES, maps: ['system'] }).architecture.map).toBe('system');
  });

  it('沒有起點就沒有 agent 聚焦', () => {
    expect(normalizePlace(placeAt({ agent: 'order-audit' }), RULES).architecture.agent).toBeUndefined();
    expect(normalizePlace(placeAt({ agent: 'order-audit', starts: new Map([['class:a', 'both']]) }), RULES).architecture.agent).toBe('order-audit');
  });

  it('只看架構的報告打開 MR 審查的網址，改停在系統架構', () => {
    expect(normalizePlace(first, { ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
  });
});
