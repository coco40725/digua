import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, type EffectScope } from 'vue';
import { createWebHashHistory, type Router } from 'vue-router';
import { listNumberedIds } from '../../place/numbered-ids';
import type { PlaceRules } from '../../place/place';
import { usePlace, type PlaceStore } from '../../composables/usePlace';
import { createPlaceRouter, linkPlaceRouter } from '../../composables/usePlaceHistory';

const NUMBERS = {
  units: listNumberedIds(['page:/orders', 'page:/cart', 'api:GET /orders']),
  spots: listNumberedIds(['backend:Shop.Api', 'backend:Shop.Api/Orders', 'cs:Shop.Orders']),
  targets: listNumberedIds(['class:cs:Shop.Orders']),
  paths: listNumberedIds([]),
  tables: listNumberedIds(['shop.orders']),
  report: 'abc1234',
};
const RULES: PlaceRules = {
  modes: ['review', 'architecture'],
  kinds: ['page', 'api'],
  units: { page: new Set(['page:/orders', 'page:/cart']), api: new Set(['api:GET /orders']) },
  firstUnits: { page: 'page:/orders', api: 'api:GET /orders' },
  scopes: new Set(['backend:Shop.Api', 'backend:Shop.Api/Orders']),
  denseScopes: new Set<string>(),
  numbers: NUMBERS,
};
const unitNumber = (key: string) => NUMBERS.units.numbers.get(key);
const spotNumber = (id: string) => NUMBERS.spots.numbers.get(id);
const REPORT = `report=${NUMBERS.report}`;

interface Opened {
  router: Router;
  store: PlaceStore;
  scope: EffectScope;
}

const opened: Opened[] = [];

async function openReport(hash = ''): Promise<Opened> {
  window.history.replaceState(null, '', `/report.html${hash}`);

  const router = createPlaceRouter(createWebHashHistory());

  await router.push(router.options.history.location);
  await router.isReady();

  const scope = effectScope();
  const store = scope.run(() => {
    const place = usePlace(RULES);

    linkPlaceRouter(place, router);

    return place;
  });

  if (store === undefined) {
    throw new Error('the effect scope did not run');
  }

  const report = { router, store, scope };

  opened.push(report);
  await settle(router);

  return report;
}

async function settle(router: Router): Promise<void> {
  await nextTick();
  await router.isReady();
  await new Promise((resolve) => window.setTimeout(resolve, 0));
  await nextTick();
}

function waitNavigation(router: Router): Promise<void> {
  return new Promise((resolve) => {
    const remove = router.afterEach(() => {
      remove();
      resolve();
    });
  });
}

async function moveBrowser(router: Router, step: -1 | 1): Promise<void> {
  const moved = waitNavigation(router);

  window.history.go(step);
  await moved;
  await nextTick();
}

afterEach(() => {
  opened.splice(0).forEach(({ router, scope }) => {
    scope.stop();
    router.options.history.destroy();
  });
});

describe('功能：網址和上一頁', () => {
  describe('規則：每走一步，瀏覽器的上一頁就退一步，下一頁再走回去', () => {
    it('往下走再打開局部圖，上一頁先關局部圖，再一層層退，最後回到 MR 審核', async () => {
      const { router, store } = await openReport();

      store.mode.value = 'architecture';
      await settle(router);
      store.dependencyScope.value = 'backend:Shop.Api';
      await settle(router);
      store.dependencyScope.value = 'backend:Shop.Api/Orders';
      await settle(router);
      store.moveArchitecture({ starts: new Map([['class:cs:Shop.Orders', 'both']]) });
      await settle(router);

      await moveBrowser(router, -1);
      expect([store.dependencyScope.value, store.place.value.architecture.starts.size]).toEqual(['backend:Shop.Api/Orders', 0]);
      await moveBrowser(router, -1);
      expect(store.dependencyScope.value).toBe('backend:Shop.Api');
      await moveBrowser(router, -1);
      expect(store.dependencyScope.value).toBeNull();
      await moveBrowser(router, -1);
      expect(store.mode.value).toBe('review');
      await moveBrowser(router, 1);
      expect([store.mode.value, store.dependencyScope.value]).toEqual(['architecture', null]);
    });

    it('按上一頁之後，歷史紀錄的筆數不變', async () => {
      const { router, store } = await openReport();

      store.mode.value = 'architecture';
      await settle(router);
      const length = window.history.length;

      await moveBrowser(router, -1);
      await settle(router);

      expect(window.history.length).toBe(length);
      expect(router.currentRoute.value.path).toBe('/review/page');
    });

    it('切到系統架構、換層、開資料表同時發生，只算一步', async () => {
      const { router, store } = await openReport();
      const push = vi.spyOn(router, 'push');

      store.mode.value = 'review';
      await settle(router);
      expect(push).not.toHaveBeenCalled();

      store.mode.value = 'architecture';
      store.dependencyScope.value = 'backend:Shop.Api';
      store.openSchemaPlace('shop.orders');
      await settle(router);

      expect(push).toHaveBeenCalledTimes(1);
      expect(router.currentRoute.value.fullPath).toBe(`/architecture/dependencies/${spotNumber('backend:Shop.Api')}?schema=0&${REPORT}`);
      await moveBrowser(router, -1);
      expect(router.currentRoute.value.fullPath).toBe(`/review/page?unit=${unitNumber('page:/orders')}&${REPORT}`);
    });
  });

  describe('規則：重新整理或把網址貼到新分頁，會回到同一個位置', () => {
    it('網址記著層、標出的卡和只追下游的起點，打開後三樣都對', async () => {
      const { store } = await openReport(`#/architecture/dependencies/${spotNumber('backend:Shop.Api')}?card=${spotNumber('cs:Shop.Orders')}&start=0.down&${REPORT}`);

      expect(store.mode.value).toBe('architecture');
      expect(store.dependencyScope.value).toBe('backend:Shop.Api');
      expect(store.dependencyCard.value).toBe('cs:Shop.Orders');
      expect([...store.place.value.architecture.starts]).toEqual([['class:cs:Shop.Orders', 'down']]);
    });
  });

  describe('規則：別份報告的網址不會亂套，停在最上層', () => {
    it('網址裡的層、卡、起點都不套用，也不多一筆上一頁', async () => {
      const before = window.history.length;
      const { router, store } = await openReport(`#/architecture/dependencies/${spotNumber('backend:Shop.Api')}?card=${spotNumber('cs:Shop.Orders')}&start=0.down&report=zzzzzzz`);

      expect([store.mode.value, store.dependencyScope.value, store.dependencyCard.value]).toEqual(['architecture', null, undefined]);
      expect(store.place.value.architecture.starts.size).toBe(0);
      expect(router.currentRoute.value.fullPath).toBe(`/architecture/dependencies?${REPORT}`);
      expect(window.history.length).toBe(before);
    });
  });

  describe('規則：網址裡有報告沒有的東西就改到最近的合理位置，不會壞掉，也不多一筆上一頁', () => {
    it('第一次打開報告，網址補上位置，上一頁沒有變多', async () => {
      const before = window.history.length;
      const { router } = await openReport();

      expect(router.currentRoute.value.fullPath).toBe(`/review/page?unit=${unitNumber('page:/orders')}&${REPORT}`);
      expect(window.location.hash).toBe(`#/review/page?unit=${unitNumber('page:/orders')}&${REPORT}`);
      expect(window.history.length).toBe(before);
    });

    it('編號 99 不存在，回到相依地圖最上層', async () => {
      const before = window.history.length;
      const { router, store } = await openReport(`#/architecture/dependencies/99?card=99&start=99.both&${REPORT}`);

      expect(store.dependencyScope.value).toBeNull();
      expect(router.currentRoute.value.fullPath).toBe(`/architecture/dependencies?${REPORT}`);
      expect(window.history.length).toBe(before);
    });
  });

  describe('規則：舊版的網址還打得開', () => {
    it('舊的系統地圖網址換成相依地圖，不多一筆上一頁', async () => {
      const before = window.history.length;
      const { router, store } = await openReport('#/architecture/system/backend:Shop.Api?start=both:class:cs:Shop.Orders');

      expect(store.mode.value).toBe('architecture');
      expect(router.currentRoute.value.fullPath).toBe(`/architecture/dependencies?${REPORT}`);
      expect(window.history.length).toBe(before);
    });
  });

  describe('規則：換到相依地圖的另一層，先前標出的卡就不再標', () => {
    it('在 Orders 標了一張卡，回上一層後標記消失', async () => {
      const { router, store } = await openReport();

      store.mode.value = 'architecture';
      store.moveArchitecture({ scope: 'backend:Shop.Api/Orders', card: 'cs:Shop.Orders' });
      await settle(router);
      expect(router.currentRoute.value.query.card).toBe(String(spotNumber('cs:Shop.Orders')));
      store.dependencyScope.value = 'backend:Shop.Api';
      await settle(router);
      expect(store.dependencyCard.value).toBeUndefined();
      expect(router.currentRoute.value.query.card).toBeUndefined();
    });
  });
});
