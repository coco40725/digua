import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findEdge, loadFixtureSnapshot } from './fixture-snapshot.ts';

test('a call through a path alias reaches the imported function', () => {
  assert.equal(findEdge('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage', 'ts:react-app/src/components/OrderTable.tsx:OrderTable')?.kind, 'renders');
});

test('a direct call is an exact calls edge', () => {
  const edge = findEdge('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage', 'ts:react-app/src/orders/useOrders.ts:useOrders');

  assert.deepEqual([edge?.kind, edge?.resolution], ['calls', 'exact']);
});

test('a call inside a nested handler belongs to the enclosing component', () => {
  assert.equal(findEdge('ts:react-app/src/orders/EditOrderPage.tsx:EditOrderPage', 'ts:react-app/src/api/orderApi.ts:orderApi.update')?.kind, 'calls');
});

test('a function passed as an argument is a delegate edge', () => {
  const edge = findEdge('ts:react-app/src/components/OrderTable.tsx:OrderTable', 'ts:react-app/src/orders/formatOrder.tsx:formatOrder');

  assert.deepEqual([edge?.kind, edge?.resolution], ['calls', 'delegate']);
});

test('using a gql document links the function to the operation', () => {
  assert.equal(findEdge('ts:react-app/src/orders/useOrders.ts:useOrders', 'ts:react-app/src/orders/queries.ts:ORDERS')?.resolution, 'exact');
});

test('a lazy component renders the default export of the imported module', () => {
  assert.equal(findEdge('ts:react-app/src/App.tsx:ReportsPage', 'ts:react-app/src/reports/ReportsPage.tsx:default')?.kind, 'renders');
});

test('a call into a missing local module is recorded as unresolved', () => {
  const unresolved = loadFixtureSnapshot().unresolved.find((entry) => entry.reason === 'unresolved-symbol');

  assert.equal(unresolved?.detail, "archive from '../api/missing'");
});

test('calls into packages outside the repository are not reported as unresolved', () => {
  const packageCalls = loadFixtureSnapshot().unresolved.filter((entry) => entry.detail?.includes('@apollo/client'));

  assert.deepEqual(packageCalls, []);
});

test('passing an untagged GraphQL constant to a helper links to the operation', () => {
  assert.equal(findEdge('ts:react-app/src/orders/useCustomer.ts:useCustomer', 'ts:react-app/src/orders/customerQueries.ts:CUSTOMER_QUERY')?.resolution, 'exact');
});
