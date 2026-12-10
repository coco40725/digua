import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, type EffectScope } from 'vue';
import { createWebHashHistory, type Router } from 'vue-router';
import type { PlaceRules } from '../place/place';
import { usePlace, type PlaceStore } from './usePlace';
import { createPlaceRouter, linkPlaceRouter } from './usePlaceHistory';

const RULES: PlaceRules = {
  modes: ['review', 'architecture'],
  kinds: ['page', 'api'],
  maps: ['dependencies', 'system'],
  units: { page: new Set(['page:/orders', 'page:/cart']), api: new Set(['api:GET /orders']) },
  firstUnits: { page: 'page:/orders', api: 'api:GET /orders' },
  scopes: new Set(['project:Shop.Api', 'folder:Shop.Api/Orders']),
};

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

describe('位置寫進瀏覽器的上一頁、下一頁', () => {
  it('第一次打開用 replace 寫進網址，不多一筆', async () => {
    const before = window.history.length;
    const { router } = await openReport();

    expect(router.currentRoute.value.fullPath).toBe('/review/page?unit=page:/orders');
    expect(window.location.hash).toBe('#/review/page?unit=page:/orders');
    expect(window.history.length).toBe(before);
  });

  it('相依地圖往下三層，上一頁一層一層退回來，下一頁再進去', async () => {
    const { router, store } = await openReport();

    store.mode.value = 'architecture';
    await settle(router);
    store.dependencyScope.value = 'project:Shop.Api';
    await settle(router);
    store.dependencyScope.value = 'folder:Shop.Api/Orders';
    await settle(router);
    store.moveArchitecture({ starts: new Map([['class:cs:Shop.Orders', 'both']]) });
    await settle(router);

    await moveBrowser(router, -1);
    expect([store.dependencyScope.value, store.place.value.architecture.starts.size]).toEqual(['folder:Shop.Api/Orders', 0]);
    await moveBrowser(router, -1);
    expect(store.dependencyScope.value).toBe('project:Shop.Api');
    await moveBrowser(router, -1);
    expect(store.dependencyScope.value).toBeNull();
    await moveBrowser(router, -1);
    expect(store.mode.value).toBe('review');
    await moveBrowser(router, 1);
    expect([store.mode.value, store.dependencyScope.value]).toEqual(['architecture', null]);
  });

  it('退回去之後不會又被推一筆：瀏覽器的上一頁只換位置', async () => {
    const { router, store } = await openReport();

    store.mode.value = 'architecture';
    await settle(router);
    const length = window.history.length;

    await moveBrowser(router, -1);
    await settle(router);

    expect(window.history.length).toBe(length);
    expect(router.currentRoute.value.path).toBe('/review/page');
  });

  it('同一個位置不推第二筆；同一輪裡改好幾樣只推一筆，上一頁一次退回去', async () => {
    const { router, store } = await openReport();
    const push = vi.spyOn(router, 'push');

    store.mode.value = 'review';
    await settle(router);
    expect(push).not.toHaveBeenCalled();

    store.mode.value = 'architecture';
    store.architectureMap.value = 'system';
    store.openSchemaPlace('shop.orders');
    await settle(router);

    expect(push).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.fullPath).toBe('/architecture/system?schema=shop.orders');
    await moveBrowser(router, -1);
    expect(router.currentRoute.value.fullPath).toBe('/review/page?unit=page:/orders');
  });

  it('重新整理時照網址回到原本的位置', async () => {
    const { store } = await openReport('#/architecture/dependencies/project:Shop.Api?start=down:class:cs:Shop.Orders');

    expect(store.mode.value).toBe('architecture');
    expect(store.dependencyScope.value).toBe('project:Shop.Api');
    expect([...store.place.value.architecture.starts]).toEqual([['class:cs:Shop.Orders', 'down']]);
  });

  it('網址對不上報告時修正後用 replace 寫回，不多一筆', async () => {
    const before = window.history.length;
    const { router, store } = await openReport('#/architecture/dependencies/folder:gone');

    expect(store.dependencyScope.value).toBeNull();
    expect(router.currentRoute.value.fullPath).toBe('/architecture/dependencies');
    expect(window.history.length).toBe(before);
  });
});
