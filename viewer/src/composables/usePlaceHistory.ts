import { defineComponent, inject, onScopeDispose, watch } from 'vue';
import { createRouter, createWebHashHistory, routerKey, type RouteLocationNormalizedLoaded, type Router, type RouterHistory } from 'vue-router';
import { normalizePlace, type Place, type PlaceNumbers } from '../place/place';
import { decodePlace, encodePlace, formatPlaceRoute, PLACE_ROUTE_PATHS } from '../place/place-route';
import { isStartPath } from '../start/start-page';
import type { PlaceStore } from './usePlace';

const PlaceView = defineComponent({ name: 'PlaceView', render: () => null });

export function createPlaceRouter(history: RouterHistory = createWebHashHistory()): Router {
  const routes = [...PLACE_ROUTE_PATHS, '/:rest(.*)*'].map((path) => ({ path, component: PlaceView }));

  return createRouter({ history, routes });
}

function formatPlace(place: Place, numbers: PlaceNumbers): string {
  const route = encodePlace(place, numbers);

  return formatPlaceRoute(route.path, route.query);
}

export function linkPlaceRouter(store: PlaceStore, router: Router): void {
  const { numbers } = store.rules;
  let expected = '';
  let browserMove = false;
  const markBrowserMove = () => (browserMove = true);

  function applyRoute(route: RouteLocationNormalizedLoaded): void {
    store.place.value = normalizePlace(decodePlace(route.path, route.query, store.place.value, numbers), store.rules);
    expected = formatPlace(store.place.value, numbers);

    if (expected !== formatPlaceRoute(route.path, route.query)) {
      void router.replace(encodePlace(store.place.value, numbers));
    }
  }

  applyRoute(router.currentRoute.value);

  const removeListener = router.options.history.listen(markBrowserMove);

  const removeHook = router.afterEach((to) => {
    if (browserMove) {
      browserMove = false;

      if (isStartPath(window.location.pathname) && window.location.hash === '') {
        window.location.reload();

        return;
      }

      applyRoute(to);
    }
  });

  watch(store.place, (place) => {
    const target = formatPlace(place, numbers);

    if (target !== expected) {
      expected = target;
      void router.push(encodePlace(place, numbers));
    }
  });
  onScopeDispose(() => {
    removeListener();
    removeHook();
  });
}

export function usePlaceHistory(store: PlaceStore): void {
  const router = inject(routerKey, null);

  if (router !== null) {
    linkPlaceRouter(store, router);
  }
}
