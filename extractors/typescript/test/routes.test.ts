import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findEdge, loadFixtureSnapshot } from './fixture-snapshot.ts';

function listPageRoutes(): string[] {
  return loadFixtureSnapshot()
    .symbols.flatMap((symbol) => (symbol.entrypoint === undefined ? [] : [symbol.entrypoint.route]))
    .sort();
}

test('nested, index, lazy and router-object routes all become pages', () => {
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

test('an index route renders its own element and the parent layout', () => {
  assert.ok(findEdge('ts:react-app/src/App.tsx:route:/orders', 'ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'));
  assert.ok(findEdge('ts:react-app/src/App.tsx:route:/orders', 'ts:react-app/src/components/Layout.tsx:Layout'));
});

test('a nested route does not render its sibling', () => {
  assert.equal(findEdge('ts:react-app/src/App.tsx:route:/orders/:id/edit', 'ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'), undefined);
});

test('a route object spread from another file renders its Component', () => {
  assert.equal(findEdge('ts:react-app/src/settings/settingsRoutes.tsx:route:/settings/profile', 'ts:react-app/src/settings/ProfilePage.tsx:ProfilePage')?.kind, 'renders');
});

function findPageId(route: string): string | undefined {
  return loadFixtureSnapshot().symbols.find((symbol) => symbol.entrypoint?.route === route)?.id;
}

test('routes generated from a config array render the component of each entry', () => {
  assert.ok(findEdge(findPageId('/admin/audit') ?? '', 'ts:react-app/src/admin/AuditPage.tsx:AuditPage'));
  assert.ok(findEdge(findPageId('/admin/reports/daily/*') ?? '', 'ts:react-app/src/admin/DailyReport.tsx:DailyReport'));
});

test('a config entry without a component does not become a page', () => {
  assert.equal(findPageId('/admin/reports/*'), undefined);
});

test('routes declared inside a page component are mounted under the route that renders it', () => {
  assert.ok(findEdge(findPageId('/admin/users/:id') ?? '', 'ts:react-app/src/admin/UserDetail.tsx:UserDetail'));
  assert.ok(findEdge(findPageId('/admin/users') ?? '', 'ts:react-app/src/admin/UserList.tsx:UserList'));
});

test('a component with its own routes, rendered under two routes, gets a page under each', () => {
  assert.ok(findEdge(findPageId('/admin/users/:id/history') ?? '', 'ts:react-app/src/shared/HistoryList.tsx:HistoryList'));
  assert.ok(findEdge(findPageId('/settings/profile/history') ?? '', 'ts:react-app/src/shared/HistoryList.tsx:HistoryList'));
});
