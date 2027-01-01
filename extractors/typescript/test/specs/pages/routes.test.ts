import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findEdge, loadFixtureSnapshot } from '../../fixture-snapshot.ts';
import { extractInlineProject } from '../../inline-snapshot.ts';

const PAGES = {
  'src/pages/RecordPage.tsx': `export function RecordPage() { return <main />; }\n`,
  'src/pages/ConventionPage.tsx': `export function Component() { return <main />; }\n`,
  'src/pages/WrappedPage.tsx': `export function WrappedPage() { return <main />; }\n`,
  'src/pages/StoredPage.tsx': `export function StoredPage() { return <main />; }\n`,
  'src/pages/ShellLayout.tsx': `export function ShellLayout() { return <main />; }\n`,
  'src/pages/StatusPage.tsx': `export function StatusPage() { return <main />; }\n`,
  'src/lazyPage.ts': `
export function lazyPage(load: () => Promise<unknown>) {
  return async () => ({ Component: await load() });
}
`,
};

const SNAPSHOT = extractInlineProject({
  ...PAGES,
  'src/router.tsx': `
import { createBrowserRouter } from 'react-router';
import { lazyPage } from './lazyPage.ts';

const loadStoredPage = lazyPage(() => import('./pages/StoredPage.tsx').then((pageModule) => pageModule.StoredPage));

export const router = createBrowserRouter([
  { path: '/records', lazy: () => import('./pages/RecordPage.tsx').then((pageModule) => pageModule.RecordPage) },
  { path: '/convention', lazy: () => import('./pages/ConventionPage.tsx') },
  { path: '/wrapped', lazy: lazyPage(() => import('./pages/WrappedPage.tsx').then((pageModule) => pageModule.WrappedPage)) },
  { path: '/stored', lazy: loadStoredPage },
]);
`,
  'src/otherRouters.tsx': `
import { createHashRouter, createMemoryRouter, useRoutes } from 'react-router';
import { RecordPage } from './pages/RecordPage.tsx';

export const hashRouter = createHashRouter([{ path: '/hash', element: <RecordPage /> }]);
export const memoryRouter = createMemoryRouter([{ path: '/memory', element: <RecordPage /> }]);

export function HookRoutes() {
  return useRoutes([{ path: '/hook', element: <RecordPage /> }]);
}
`,
  'src/jsxRoutes.tsx': `
import { createRoutesFromElements, Route } from 'react-router';
import { lazyPage } from './lazyPage.ts';

const loadShell = lazyPage(() => import('./pages/ShellLayout.tsx').then((pageModule) => pageModule.ShellLayout));
const loadStatus = lazyPage(() => import('./pages/StatusPage.tsx').then((pageModule) => pageModule.StatusPage));

export const electricRoutes = createRoutesFromElements(
  <Route path="/electric" lazy={loadShell}>
    <Route path="status" lazy={loadStatus} />
  </Route>,
);
`,
});

function findRoute(route: string) {
  return SNAPSHOT.symbols.find((symbol) => symbol.entrypoint?.route === route);
}

function listRendered(route: string): string[] {
  const routeId = findRoute(route)?.id;

  return SNAPSHOT.edges.filter((edge) => edge.from === routeId && edge.kind === 'renders').map((edge) => edge.to);
}

function listPageRoutes(): string[] {
  return loadFixtureSnapshot()
    .symbols.flatMap((symbol) => (symbol.entrypoint === undefined ? [] : [symbol.entrypoint.route]))
    .sort();
}

function findPageId(route: string): string | undefined {
  return loadFixtureSnapshot().symbols.find((symbol) => symbol.entrypoint?.route === route)?.id;
}

describe('功能：找出頁面', () => {
  describe('規則：路由裡有畫面的每個網址都列成一頁，子路由接上外層的網址', () => {
    test('巢狀、index、延遲載入、路由物件四種寫法：全部列出來，網址是完整的', () => {
      assert.deepEqual(listPageRoutes(), [
        '/admin/*',
        '/admin/audit',
        '/admin/reports/daily/*',
        '/admin/users',
        '/admin/users/*',
        '/admin/users/:id',
        '/admin/users/:id/history',
        '/dashboard',
        '/orders',
        '/orders/:id/edit',
        '/reports',
        '/settings/profile',
        '/settings/profile/history',
      ]);
    });

    test('用 `createHashRouter`、`createMemoryRouter`、`useRoutes` 寫的路由：三種都列，連得到頁面元件', () => {
      for (const route of ['/hash', '/memory', '/hook']) {
        assert.ok(findRoute(route), route);
        assert.ok(listRendered(route).some((target) => target.endsWith(':RecordPage')), route);
      }
    });

    test('設定檔裡只有網址、沒有元件的項目：不算一頁', () => {
      assert.equal(findPageId('/admin/reports/*'), undefined);
    });
  });

  describe('規則：一頁會連到它自己的元件和外層的版面，不會連到隔壁的頁面', () => {
    test('`/orders` 用 index 路由寫：連到訂單頁，也連到外層的版面', () => {
      assert.ok(findEdge('ts:react-app/src/App.tsx:route:/orders', 'ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'));
      assert.ok(findEdge('ts:react-app/src/App.tsx:route:/orders', 'ts:react-app/src/components/Layout.tsx:Layout'));
    });

    test('訂單編輯頁和訂單頁在同一層：編輯頁不會連到訂單頁', () => {
      assert.equal(findEdge('ts:react-app/src/App.tsx:route:/orders/:id/edit', 'ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'), undefined);
    });

    test('路由寫在另一個檔案再展開進來：連得到那一頁的元件', () => {
      assert.equal(findEdge('ts:react-app/src/settings/settingsRoutes.tsx:route:/settings/profile', 'ts:react-app/src/settings/ProfilePage.tsx:ProfilePage')?.kind, 'renders');
    });

    test('路由用陣列一次產生：每一頁連到各自的元件', () => {
      assert.ok(findEdge(findPageId('/admin/audit') ?? '', 'ts:react-app/src/admin/AuditPage.tsx:AuditPage'));
      assert.ok(findEdge(findPageId('/admin/reports/daily/*') ?? '', 'ts:react-app/src/admin/DailyReport.tsx:DailyReport'));
    });
  });

  describe('規則：頁面元件裡還有自己的路由時，接在用到它的那一頁底下', () => {
    test('使用者管理頁裡再分清單和明細：兩頁的網址都接在 `/admin/users` 後面', () => {
      assert.ok(findEdge(findPageId('/admin/users/:id') ?? '', 'ts:react-app/src/admin/UserDetail.tsx:UserDetail'));
      assert.ok(findEdge(findPageId('/admin/users') ?? '', 'ts:react-app/src/admin/UserList.tsx:UserList'));
    });

    test('同一個歷史紀錄元件放在兩頁裡：兩頁底下各列一頁', () => {
      assert.ok(findEdge(findPageId('/admin/users/:id/history') ?? '', 'ts:react-app/src/shared/HistoryList.tsx:HistoryList'));
      assert.ok(findEdge(findPageId('/settings/profile/history') ?? '', 'ts:react-app/src/shared/HistoryList.tsx:HistoryList'));
    });
  });

  describe('規則：延遲載入的頁面，連得到實際載入的元件', () => {
    test('在 `then` 裡挑了一個元件：連到那個元件', () => {
      assert.deepEqual(listRendered('/records'), ['ts:src/pages/RecordPage.tsx:RecordPage']);
    });

    test('沒有寫 `then`：連到檔案匯出的 `Component`', () => {
      assert.deepEqual(listRendered('/convention'), ['ts:src/pages/ConventionPage.tsx:Component']);
    });

    test('載入的寫法外面再包一層函式：照樣連得到', () => {
      assert.deepEqual(listRendered('/wrapped'), ['ts:src/pages/WrappedPage.tsx:WrappedPage']);
    });

    test('載入的寫法先存成變數：照樣連得到', () => {
      assert.deepEqual(listRendered('/stored'), ['ts:src/pages/StoredPage.tsx:StoredPage']);
    });

    test('外層版面和頁面都延遲載入：兩個都連得到', () => {
      assert.deepEqual(listRendered('/electric/status').sort(), ['ts:src/pages/ShellLayout.tsx:ShellLayout', 'ts:src/pages/StatusPage.tsx:StatusPage']);
    });

    test('存成變數的載入寫法：變數本身也連到那個元件', () => {
      const rendered = SNAPSHOT.edges.filter((edge) => edge.from === 'ts:src/router.tsx:loadStoredPage' && edge.kind === 'renders').map((edge) => edge.to);

      assert.deepEqual(rendered, ['ts:src/pages/StoredPage.tsx:StoredPage']);
    });
  });
});
