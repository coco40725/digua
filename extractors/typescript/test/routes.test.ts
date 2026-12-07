import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findEdge, loadFixtureSnapshot } from './fixture-snapshot.ts';

function listPageRoutes(): string[] {
  return loadFixtureSnapshot()
    .symbols.flatMap((symbol) => (symbol.entrypoint === undefined ? [] : [symbol.entrypoint.route]))
    .sort();
}

test('nested, index, lazy and router-object routes all become pages', () => {
  assert.deepEqual(listPageRoutes(), ['/dashboard', '/orders', '/orders/:id/edit', '/reports', '/settings/profile']);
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
