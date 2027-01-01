import { describe, expect, it } from 'vitest';
import { listNumberedIds } from '../../place/numbered-ids';
import { createFirstPlace, normalizePlace, type Place, type PlaceRules } from '../../place/place';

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

describe('功能：agent 聚焦', () => {
  describe('規則：關掉局部圖，或 agent 清掉聚焦，就離開聚焦', () => {
    it('網址寫著聚焦但沒有起點，不當成聚焦', () => {
      expect(normalizePlace(placeAt({ agent: 1 }), RULES).architecture.agent).toBeUndefined();
      expect(normalizePlace(placeAt({ agent: 1, starts: new Map([['class:a', 'both']]) }), RULES).architecture.agent).toBe(1);
    });
  });
});
