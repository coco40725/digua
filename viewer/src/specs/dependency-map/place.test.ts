import { describe, expect, it } from 'vitest';
import { listNumberedIds } from '../../place/numbered-ids';
import { createFirstPlace, isDefaultExplorer, normalizePlace, type Place, type PlaceRules } from '../../place/place';
import { decodePlace, encodePlace, isSamePlace } from '../../place/place-route';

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

const DENSE = 'backend:Shop.Api/Orders';
const rules: PlaceRules = { ...RULES, denseScopes: new Set([DENSE]) };

describe('功能：相依地圖', () => {
  describe('規則：一層有 25 張以上的卡，預設改用探索模式，最上層一律是圖', () => {
    it('在最上層，網址指定別種畫法也不理', () => {
      expect(normalizePlace(placeAt({ scope: null, layout: 'explorer' }), rules).architecture.layout).toBeUndefined();
    });

    it('自動切成探索時畫面才提示，自己選的不提示', () => {
      expect(isDefaultExplorer({ scope: DENSE }, rules)).toBe(true);
      expect(isDefaultExplorer({ scope: DENSE, layout: 'graph' }, rules)).toBe(false);
      expect(isDefaultExplorer({ scope: 'backend:Shop.Api', layout: 'explorer' }, rules)).toBe(false);
      expect(isDefaultExplorer({ scope: 'backend:Shop.Api' }, rules)).toBe(false);
    });
  });

  describe('規則：每一層都能自己選圖或探索，重新整理和上一頁都記得', () => {
    it('跟預設不同時記在網址裡，重新整理還在', () => {
      const graphOnDense = normalizePlace(placeAt({ scope: DENSE, layout: 'graph' }), rules);
      const explorerOnSparse = normalizePlace(placeAt({ scope: 'backend:Shop.Api', layout: 'explorer' }), rules);

      expect(normalizePlace(placeAt({ scope: DENSE, layout: 'explorer' }), rules).architecture.layout).toBeUndefined();
      expect(encodePlace(graphOnDense, NUMBERS).query.matrix).toBe('0');
      expect(encodePlace(explorerOnSparse, NUMBERS).query.matrix).toBe('2');
      expect(roundTrip(graphOnDense).architecture.layout).toBe('graph');
      expect(roundTrip(explorerOnSparse).architecture.layout).toBe('explorer');
    });

    it('換了畫法再按上一頁，回到原本的畫法', () => {
      const graph = normalizePlace(placeAt({ scope: 'backend:Shop.Api' }), rules);
      const explorer = normalizePlace(placeAt({ scope: 'backend:Shop.Api', layout: 'explorer' }), rules);

      expect(isSamePlace(graph, explorer, NUMBERS)).toBe(false);
    });
  });
});
