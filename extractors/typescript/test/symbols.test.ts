import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSymbol } from './fixture-snapshot.ts';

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

test('constants that are not functions are not symbols', () => {
  assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:client'), undefined);
});
