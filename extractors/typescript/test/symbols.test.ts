import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSymbol, loadFixtureSnapshot } from './fixture-snapshot.ts';

test('a function returning JSX with a capitalized name is a component', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage')?.kind, 'component');
});

test('a hook without JSX is a plain function', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/useOrders.ts:useOrders')?.kind, 'function');
});

test('a lowercase function returning JSX stays a function', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/formatOrder.tsx:formatOrder')?.kind, 'function');
});

test('a component wrapped in memo is named after its variable', () => {
  assert.equal(findSymbol('ts:react-app/src/components/OrderTable.tsx:OrderTable')?.kind, 'component');
});

test('a gql document assigned to a constant is an operation', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/queries.ts:ORDERS')?.kind, 'operation');
});

test('functions inside an exported object are named object.member', () => {
  assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:orderApi.update')?.kind, 'function');
  assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:orderApi.list')?.kind, 'function');
});

test('an anonymous default export function is named default', () => {
  assert.equal(findSymbol('ts:react-app/src/reports/ReportsPage.tsx:default')?.kind, 'component');
});

test('a function nested inside a component is part of the component, not a symbol', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/EditOrderPage.tsx:save'), undefined);
});

test('constants that hold literal values are not symbols', () => {
  assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:API_BASE'), undefined);
});

test('a constant filled by a call while the module loads is a symbol', () => {
  assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:client')?.kind, 'function');
});

test('an untagged GraphQL string constant is an operation', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/customerQueries.ts:CUSTOMER_QUERY')?.kind, 'operation');
});

test('ordinary text that starts with the word query is not an operation', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/customerQueries.ts:HELP_TEXT'), undefined);
});

test('a test file gets one symbol for the whole file next to its own functions', () => {
  assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.test.tsx:renderOrdersPage')?.kind, 'function');
  assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.test.tsx:(file)')?.kind, 'function');
});

test('a test file links to the code it uses, so coverage can see what it tests', () => {
  const targets = loadFixtureSnapshot().edges.filter((edge) => edge.from === 'ts:react-app/src/orders/OrdersPage.test.tsx:(file)').map((edge) => edge.to);

  assert.ok(targets.includes('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'), targets.join(', '));
});

test('a route written inside a test file does not make a page', () => {
  const routes = loadFixtureSnapshot().symbols.flatMap((symbol) => (symbol.entrypoint === undefined ? [] : [symbol.entrypoint.route]));

  assert.ok(!routes.includes('/test-only'), routes.join(', '));
});
