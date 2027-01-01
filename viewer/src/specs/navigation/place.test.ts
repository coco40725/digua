import { describe, expect, it } from 'vitest';
import { computeReportMark, listNumberedIds } from '../../place/numbered-ids';
import { createFirstPlace, normalizePlace, type Place, type PlaceRules } from '../../place/place';
import { decodePlace, encodePlace, formatPlaceRoute, isSamePlace } from '../../place/place-route';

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

function roundTrip(place: Place): Place {
  const route = encodePlace(place, NUMBERS);

  return decodePlace(route.path, route.query, first, NUMBERS);
}

function decodeAt(path: string, query: Record<string, string | string[] | null> = {}, fallback: Place = first): Place {
  return decodePlace(path, { report: NUMBERS.report, ...query }, fallback, NUMBERS);
}

const at = placeAt({ scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Orders', starts: new Map([['class:cs:Shop.Orders', 'both']]), paths: new Set(['route-1']) });
const route = encodePlace({ ...at, schema: { table: 'shop.orders' } }, NUMBERS);

describe('功能：網址和上一頁', () => {
  describe('規則：重新整理或把網址貼到新分頁，會回到同一個位置', () => {
    it('七樣東西寫進網址再讀回來，位置一樣', () => {
      const place: Place = {
        ...placeAt({ scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Orders', starts: new Map([['class:cs:Shop.Orders', 'both'], ['table:shop.orders', 'up']]), paths: new Set(['route-1']), agent: 1765353600000 }),
        schema: { table: 'shop.orders' },
      };
      const route = encodePlace(place, NUMBERS);
      const formatted = formatPlaceRoute(route.path, route.query);

      expect(route.path).toMatch(/^\/architecture\/dependencies\/\d+$/);
      expect(formatted).toMatch(/^[/a-z0-9?=&.-]+$/);
      expect(route.query.agent).toBe('1765353600000');
      expect(isSamePlace(roundTrip(place), place, NUMBERS)).toBe(true);
      expect(roundTrip(place).architecture.card).toBe('cs:Shop.Orders');
      expect([...roundTrip(place).architecture.starts]).toEqual([['class:cs:Shop.Orders', 'both'], ['table:shop.orders', 'up']]);
      expect(roundTrip(place).schema).toEqual({ table: 'shop.orders' });
    });

    it('看的是 `/orders` 頁面，網址寫 `/review/page` 加上它的編號', () => {
      expect(encodePlace(first, NUMBERS)).toEqual({ path: '/review/page', query: { unit: String(NUMBERS.units.numbers.get('page:/orders')), report: 'abc1234' } });
    });

    it('網址只有 `?schema`，打開全部資料表；沒寫就不打開', () => {
      const place = { ...first, schema: {} };

      expect(encodePlace(place, NUMBERS).query.schema).toBe('');
      expect(decodeAt('/review/page', { schema: null }).schema).toEqual({});
      expect(decodeAt('/review/page').schema).toBeUndefined();
    });
  });

  describe('規則：網址只有英文、數字和符號，名字再怪也貼得出去', () => {
    it('資料夾叫「訂單 #1?」、類別帶 `<T>`，網址裡沒有這些字，還是讀得回來', () => {
      const place = placeAt({ scope: ODD_SCOPE, starts: new Map([[ODD_CLASS, 'down']]) });
      const route = encodePlace(place, NUMBERS);

      expect(formatPlaceRoute(route.path, route.query)).toMatch(/^[/a-z0-9?=&.-]+$/);
      expect(roundTrip(place).architecture.scope).toBe(ODD_SCOPE);
      expect([...roundTrip(place).architecture.starts]).toEqual([[ODD_CLASS, 'down']]);
    });
  });

  describe('規則：別份報告的網址不會亂套，停在最上層', () => {
    it('五樣都不認，只留在系統架構', () => {
      const decoded = decodePlace(route.path, { ...route.query, report: 'zzzzzzz' }, first, NUMBERS);

      expect(decoded.mode).toBe('architecture');
      expect(decoded.architecture).toEqual({ scope: null, starts: new Map(), paths: new Set() });
      expect(decoded.schema).toBeUndefined();
    });

    it('舊網址指著 `/cart`，打開是第一個入口 `/orders`', () => {
      const unit = String(NUMBERS.units.numbers.get('page:/cart'));

      expect(decodePlace(route.path, { ...route.query, report: undefined }, first, NUMBERS).architecture.scope).toBeNull();
      expect(normalizePlace(decodePlace('/review/page', { unit }, first, NUMBERS), RULES).review.unit).toBe('page:/orders');
      expect(decodePlace('/review/page', { unit, report: 'abc1234' }, first, NUMBERS).review.unit).toBe('page:/cart');
    });

    it('系統架構和 MR 審核的網址都帶著是哪一份報告', () => {
      expect(route.query.report).toBe('abc1234');
      expect(encodePlace(first, NUMBERS).query.report).toBe('abc1234');
    });

    it('報告內容一樣，代號就一樣；多一個項目，代號就變', () => {
      const lists = [listNumberedIds(['a', 'b']), listNumberedIds(['c'])];
      const mark = computeReportMark(lists);

      expect(mark).toMatch(/^[0-9a-z]{7}$/);
      expect(computeReportMark([listNumberedIds(['b', 'a']), listNumberedIds(['c'])])).toBe(mark);
      expect(computeReportMark([listNumberedIds(['a', 'b', 'x']), listNumberedIds(['c'])])).not.toBe(mark);
      expect(computeReportMark([listNumberedIds(['a']), listNumberedIds(['b', 'c'])])).not.toBe(mark);
    });
  });

  describe('規則：網址裡有報告沒有的東西就改到最近的合理位置，不會壞掉，也不多一筆上一頁', () => {
    it('編號 999、文字寫法、怪方向全部忽略', () => {
      const decoded = decodeAt('/architecture/dependencies/999', { card: '999', start: ['999.both', 'both:class:cs:Shop.Orders', '1.sideways'], path: ['x', '7'], schema: '999' });

      expect(decoded.architecture.scope).toBeNull();
      expect(decoded.architecture.card).toBeUndefined();
      expect(decoded.architecture.starts.size).toBe(0);
      expect(decoded.architecture.paths.size).toBe(0);
      expect(decoded.schema).toEqual({});
    });

    it('網址是 `/review/nothing`，留在原本的系統架構', () => {
      const fallback = placeAt({ scope: 'backend:Shop.Api' });

      expect(decodeAt('/', {}, fallback)).toEqual(fallback);
      expect(decodeAt('/review/nothing', {}, fallback).mode).toBe('architecture');
      expect(decodeAt('/review/api', {}, fallback).architecture.scope).toBe('backend:Shop.Api');
    });

    it('頁面不見了改看第一個頁面，換到 API 就看第一個 API', () => {
      expect(normalizePlace({ ...first, review: { kind: 'page', unit: 'page:/gone' } }, RULES).review.unit).toBe('page:/orders');
      expect(normalizePlace({ ...first, review: { kind: 'api', unit: 'page:/orders' } }, RULES).review.unit).toBe('api:GET /orders');
    });

    it('網址的層其實是一個類別，回到最上層；卡不見了就不標', () => {
      expect(normalizePlace(placeAt({ scope: 'cs:Shop.Orders' }), RULES).architecture.scope).toBeNull();
      expect(normalizePlace(placeAt({ card: 'gone' }), RULES).architecture.card).toBeUndefined();
    });
  });

  describe('規則：舊版的網址還打得開', () => {
    it('報告對得上時，舊的系統地圖網址也換到最上層', () => {
      const decoded = decodeAt('/architecture/system/whatever', { start: '0.both' });

      expect(decoded.mode).toBe('architecture');
      expect(decoded.architecture.scope).toBeNull();
      expect(encodePlace(decoded, NUMBERS).path).toBe('/architecture/dependencies');
    });

    it('舊網址分兩個參數寫兩條路線，兩條都勾起來', () => {
      expect(decodeAt('/architecture/dependencies', { path: ['1', '0'] }).architecture.paths).toEqual(new Set(['route-1', 'route-2']));
    });
  });

  describe('規則：打開報告先看 MR 審核的第一個入口，只看架構的報告直接停在系統架構', () => {
    it('先看到 `/orders` 頁面的 MR 審核', () => {
      expect(first.mode).toBe('review');
      expect(first.review).toEqual({ kind: 'page', unit: 'page:/orders' });
      expect(first.architecture.scope).toBeNull();
      expect(first.architecture.card).toBeUndefined();
    });

    it('報告沒有 MR 審核，直接看系統架構', () => {
      expect(createFirstPlace({ ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
    });

    it('網址寫 MR 審核，但報告沒有，改到系統架構', () => {
      expect(normalizePlace(first, { ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
    });
  });
});
