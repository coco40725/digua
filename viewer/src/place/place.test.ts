import { describe, expect, it } from 'vitest';
import { createViewData } from '../test/view-data-fixtures';
import { computeReportMark, listNumberedIds } from './numbered-ids';
import { createFirstPlace, isDefaultExplorer, normalizePlace, type Place, type PlaceRules } from './place';
import { decodePlace, encodePlace, formatPlaceRoute, isSamePlace } from './place-route';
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

function roundTrip(place: Place): Place {
  const route = encodePlace(place, NUMBERS);

  return decodePlace(route.path, route.query, first, NUMBERS);
}

function decodeAt(path: string, query: Record<string, string | string[] | null> = {}, fallback: Place = first): Place {
  return decodePlace(path, { report: NUMBERS.report, ...query }, fallback, NUMBERS);
}

describe('第一個位置', () => {
  it('一條路線一個 path= 的舊網址照樣讀得懂', () => {
    expect(decodeAt('/architecture/dependencies', { path: ['1', '0'] }).architecture.paths).toEqual(new Set(['route-1', 'route-2']));
  });

  it('照規則挑第一個模式、單元種類，單元選第一個，相依地圖停在最上層', () => {
    expect(first.mode).toBe('review');
    expect(first.review).toEqual({ kind: 'page', unit: 'page:/orders' });
    expect(first.architecture.scope).toBeNull();
    expect(first.architecture.card).toBeUndefined();
  });

  it('只看架構的報告直接停在系統架構', () => {
    expect(createFirstPlace({ ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
  });
});

describe('網址裡只有數字', () => {
  it('數字是照字元碼排序後的位置，跟 ViewData 裡的順序無關', () => {
    expect(listNumberedIds(['b', 'a', 'B', 'a']).keys).toEqual(['B', 'a', 'b']);
  });

  it('MR 審查寫成 /review/種類，選的入口放 unit 的編號', () => {
    expect(encodePlace(first, NUMBERS)).toEqual({ path: '/review/page', query: { unit: String(NUMBERS.units.numbers.get('page:/orders')), report: 'abc1234' } });
  });

  it('層、標出的卡、局部圖的起點和方向、路線、agent 聚焦、資料表結構都換成數字，讀回來一樣', () => {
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

  it('名字裡有空白、#、?、/、<T>、中文，網址照樣只有數字，讀得回來', () => {
    const place = placeAt({ scope: ODD_SCOPE, starts: new Map([[ODD_CLASS, 'down']]) });
    const route = encodePlace(place, NUMBERS);

    expect(formatPlaceRoute(route.path, route.query)).toMatch(/^[/a-z0-9?=&.-]+$/);
    expect(roundTrip(place).architecture.scope).toBe(ODD_SCOPE);
    expect([...roundTrip(place).architecture.starts]).toEqual([[ODD_CLASS, 'down']]);
  });

  it('打開全部資料表結構時 schema 是空字串，網址只寫 ?schema 也算打開', () => {
    const place = { ...first, schema: {} };

    expect(encodePlace(place, NUMBERS).query.schema).toBe('');
    expect(decodeAt('/review/page', { schema: null }).schema).toEqual({});
    expect(decodeAt('/review/page').schema).toBeUndefined();
  });

  it('起點沒寫方向時當成兩邊都追', () => {
    const number = String(NUMBERS.targets.numbers.get('class:cs:Shop.Orders'));

    expect([...decodeAt('/architecture/dependencies', { start: number }).architecture.starts]).toEqual([['class:cs:Shop.Orders', 'both']]);
  });

  it('不認得的數字和舊網址的文字 id 一律丟掉，不當成別的東西', () => {
    const decoded = decodeAt('/architecture/dependencies/999', { card: '999', start: ['999.both', 'both:class:cs:Shop.Orders', '1.sideways'], path: ['x', '7'], schema: '999' });

    expect(decoded.architecture.scope).toBeNull();
    expect(decoded.architecture.card).toBeUndefined();
    expect(decoded.architecture.starts.size).toBe(0);
    expect(decoded.architecture.paths.size).toBe(0);
    expect(decoded.schema).toEqual({});
  });

  it('拿掉的系統地圖網址換成相依地圖的最上層', () => {
    const decoded = decodeAt('/architecture/system/whatever', { start: '0.both' });

    expect(decoded.mode).toBe('architecture');
    expect(decoded.architecture.scope).toBeNull();
    expect(encodePlace(decoded, NUMBERS).path).toBe('/architecture/dependencies');
  });

  it('看不懂的網址回到備用的位置，模式另一邊的狀態也從備用的位置來', () => {
    const fallback = placeAt({ scope: 'backend:Shop.Api' });

    expect(decodeAt('/', {}, fallback)).toEqual(fallback);
    expect(decodeAt('/review/nothing', {}, fallback).mode).toBe('architecture');
    expect(decodeAt('/review/api', {}, fallback).architecture.scope).toBe('backend:Shop.Api');
  });
});

describe('網址記著是哪一份報告編的號', () => {
  const at = placeAt({ scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Orders', starts: new Map([['class:cs:Shop.Orders', 'both']]), paths: new Set(['route-1']) });
  const route = encodePlace({ ...at, schema: { table: 'shop.orders' } }, NUMBERS);

  it('每個網址都帶 report', () => {
    expect(route.query.report).toBe('abc1234');
    expect(encodePlace(first, NUMBERS).query.report).toBe('abc1234');
  });

  it('report 對不上這份報告時，層、卡、起點、路線、資料表都不認，停在最上層', () => {
    const decoded = decodePlace(route.path, { ...route.query, report: 'zzzzzzz' }, first, NUMBERS);

    expect(decoded.mode).toBe('architecture');
    expect(decoded.architecture).toEqual({ scope: null, starts: new Map(), paths: new Set() });
    expect(decoded.schema).toBeUndefined();
  });

  it('沒寫 report 的舊網址也一樣，MR 審查回到第一個入口', () => {
    const unit = String(NUMBERS.units.numbers.get('page:/cart'));

    expect(decodePlace(route.path, { ...route.query, report: undefined }, first, NUMBERS).architecture.scope).toBeNull();
    expect(normalizePlace(decodePlace('/review/page', { unit }, first, NUMBERS), RULES).review.unit).toBe('page:/orders');
    expect(decodePlace('/review/page', { unit, report: 'abc1234' }, first, NUMBERS).review.unit).toBe('page:/cart');
  });

  it('同一份 id 編出同一個 report；多一個或少一個 id、換到別一類都不一樣', () => {
    const lists = [listNumberedIds(['a', 'b']), listNumberedIds(['c'])];
    const mark = computeReportMark(lists);

    expect(mark).toMatch(/^[0-9a-z]{7}$/);
    expect(computeReportMark([listNumberedIds(['b', 'a']), listNumberedIds(['c'])])).toBe(mark);
    expect(computeReportMark([listNumberedIds(['a', 'b', 'x']), listNumberedIds(['c'])])).not.toBe(mark);
    expect(computeReportMark([listNumberedIds(['a']), listNumberedIds(['b', 'c'])])).not.toBe(mark);
  });
});

describe('同一個位置', () => {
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

describe('網址對不上報告時修正', () => {
  it('不存在的入口換成那個種類的第一個入口，種類換了也一樣', () => {
    expect(normalizePlace({ ...first, review: { kind: 'page', unit: 'page:/gone' } }, RULES).review.unit).toBe('page:/orders');
    expect(normalizePlace({ ...first, review: { kind: 'api', unit: 'page:/orders' } }, RULES).review.unit).toBe('api:GET /orders');
  });

  it('不是一層的單元回到最上層；不在相依地圖上的卡不標', () => {
    expect(normalizePlace(placeAt({ scope: 'cs:Shop.Orders' }), RULES).architecture.scope).toBeNull();
    expect(normalizePlace(placeAt({ card: 'gone' }), RULES).architecture.card).toBeUndefined();
  });

  it('沒有起點就沒有 agent 聚焦', () => {
    expect(normalizePlace(placeAt({ agent: 1 }), RULES).architecture.agent).toBeUndefined();
    expect(normalizePlace(placeAt({ agent: 1, starts: new Map([['class:a', 'both']]) }), RULES).architecture.agent).toBe(1);
  });

  it('只看架構的報告打開 MR 審查的網址，改停在系統架構', () => {
    expect(normalizePlace(first, { ...RULES, modes: ['architecture'] }).mode).toBe('architecture');
  });
});

describe('從報告編號', () => {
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
});

describe('一層畫成圖還是探索', () => {
  const DENSE = 'backend:Shop.Api/Orders';
  const rules: PlaceRules = { ...RULES, denseScopes: new Set([DENSE]) };

  it('跟這一層的預設一樣就不寫進網址；不一樣才寫 matrix=0 或 2，讀回來一樣', () => {
    const graphOnDense = normalizePlace(placeAt({ scope: DENSE, layout: 'graph' }), rules);
    const explorerOnSparse = normalizePlace(placeAt({ scope: 'backend:Shop.Api', layout: 'explorer' }), rules);

    expect(normalizePlace(placeAt({ scope: DENSE, layout: 'explorer' }), rules).architecture.layout).toBeUndefined();
    expect(encodePlace(graphOnDense, NUMBERS).query.matrix).toBe('0');
    expect(encodePlace(explorerOnSparse, NUMBERS).query.matrix).toBe('2');
    expect(roundTrip(graphOnDense).architecture.layout).toBe('graph');
    expect(roundTrip(explorerOnSparse).architecture.layout).toBe('explorer');
  });

  it('最上層一律畫成圖，網址裡的 layout 不算', () => {
    expect(normalizePlace(placeAt({ scope: null, layout: 'explorer' }), rules).architecture.layout).toBeUndefined();
  });

  it('不認得的值丟掉', () => {
    expect(decodeAt('/architecture/dependencies', { matrix: '9' }).architecture.layout).toBeUndefined();
    expect(decodeAt('/architecture/dependencies', { matrix: '1' }).architecture.layout).toBeUndefined();
  });

  it('同一層換畫法就是不同位置', () => {
    const graph = normalizePlace(placeAt({ scope: 'backend:Shop.Api' }), rules);
    const explorer = normalizePlace(placeAt({ scope: 'backend:Shop.Api', layout: 'explorer' }), rules);

    expect(isSamePlace(graph, explorer, NUMBERS)).toBe(false);
  });

  it('只有單元多、照預設切到探索時才算自動切換；自己選的探索或圖都不算', () => {
    expect(isDefaultExplorer({ scope: DENSE }, rules)).toBe(true);
    expect(isDefaultExplorer({ scope: DENSE, layout: 'graph' }, rules)).toBe(false);
    expect(isDefaultExplorer({ scope: 'backend:Shop.Api', layout: 'explorer' }, rules)).toBe(false);
    expect(isDefaultExplorer({ scope: 'backend:Shop.Api' }, rules)).toBe(false);
  });
});
