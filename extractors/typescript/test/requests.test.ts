import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadFixtureSnapshot } from './fixture-snapshot.ts';

function describeRequests(fromSuffix: string): string[] {
  return loadFixtureSnapshot()
    .outbound_requests.filter((request) => request.from.endsWith(fromSuffix))
    .map((request) => (request.protocol === 'http' ? `${request.method} ${request.path}` : `${request.operation} ${request.root_fields.join(',')}`));
}

test('a query lists its root fields by name, not by alias', () => {
  assert.deepEqual(describeRequests(':ORDERS'), ['query orders,currentCustomer']);
});

test('a mutation is recorded with its operation type', () => {
  assert.deepEqual(describeRequests(':SAVE_ORDER'), ['mutation saveOrder']);
});

test('an axios instance prefixes its baseURL and template parts become wildcards', () => {
  assert.deepEqual(describeRequests(':orderApi.update'), ['PUT /api/orders/*']);
});

test('fetch resolves constant URLs and drops the origin and query string', () => {
  assert.deepEqual(describeRequests(':orderApi.list'), ['GET /api/orders']);
});

test('axios verb helpers use the verb as the method', () => {
  assert.deepEqual(describeRequests(':orderApi.create'), ['POST /orders']);
});

test('fetch options set the method', () => {
  assert.deepEqual(describeRequests(':loadStats'), ['POST /api/stats']);
});

test('a fully dynamic URL is unresolved instead of a request', () => {
  const dynamic = loadFixtureSnapshot().unresolved.filter((entry) => entry.reason === 'dynamic').map((entry) => entry.from);

  assert.deepEqual(describeRequests(':orderApi.remove'), []);
  assert.deepEqual(dynamic, ['ts:react-app/src/api/orderApi.ts:orderApi.remove']);
});

test('an untagged string starting with an operation is a GraphQL document', () => {
  assert.deepEqual(describeRequests(':CUSTOMER_QUERY'), ['query customer']);
});

test('ordinary text that starts with the word query is not a GraphQL document', () => {
  assert.deepEqual(describeRequests(':HELP_TEXT'), []);
});
