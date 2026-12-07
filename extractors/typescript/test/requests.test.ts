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

test('fetch to a constant absolute URL is both an external call and a backend request, without the query string', () => {
  const externalTargets = loadFixtureSnapshot().external_calls.filter((call) => call.from.endsWith(':orderApi.list')).map((call) => `${call.service} ${call.target}`);

  assert.deepEqual(describeRequests(':orderApi.list'), ['GET /api/orders']);
  assert.deepEqual(externalTargets, ['shop.example.com GET https://shop.example.com/api/orders']);
});

test('axios verb helpers use the verb as the method', () => {
  assert.deepEqual(describeRequests(':orderApi.create'), ['POST /orders']);
});

test('fetch options set the method', () => {
  assert.deepEqual(describeRequests(':loadStats'), ['POST /api/stats']);
});

test('a URL that cannot be worked out is unresolved instead of a request', () => {
  const dynamic = loadFixtureSnapshot().unresolved.filter((entry) => entry.reason === 'dynamic').map((entry) => entry.from);

  assert.deepEqual(describeRequests(':orderApi.ping'), []);
  assert.deepEqual(dynamic, ['ts:react-app/src/api/orderApi.ts:orderApi.ping']);
});

test('a wrapper taking the URL sends nothing itself; its caller sends the request', () => {
  assert.deepEqual(describeRequests(':orderApi.remove'), []);
  assert.deepEqual(describeRequests(':deleteOrder'), ['DELETE /api/orders/7']);
});

test('a wrapper that prefixes the path gets the path and method from its caller', () => {
  assert.deepEqual(describeRequests(':request'), []);
  assert.deepEqual(describeRequests(':createCustomer'), ['POST /api/customers']);
});

test('a wrapper of a wrapper is followed to the caller', () => {
  assert.deepEqual(describeRequests(':loadStatsSummary'), ['GET /api/stats']);
});

test('a URL passed through a local object to a helper is followed to the caller', () => {
  assert.deepEqual(describeRequests(':apiRequest'), []);
  assert.deepEqual(describeRequests(':saveCustomer'), ['PUT /customers/*']);
});

test('a path parameter in the URL does not turn the function into a wrapper', () => {
  assert.deepEqual(describeRequests(':EditOrderPage'), []);
});

test('an untagged string starting with an operation is a GraphQL document', () => {
  assert.deepEqual(describeRequests(':CUSTOMER_QUERY'), ['query customer']);
});

test('ordinary text that starts with the word query is not a GraphQL document', () => {
  assert.deepEqual(describeRequests(':HELP_TEXT'), []);
});

test('a parameter named like a URL makes a wrapper even after a fixed prefix', () => {
  assert.deepEqual(describeRequests(':getJson'), []);
  assert.deepEqual(describeRequests(':loadHealth'), ['GET /api/health']);
});

test('a method taken from a rest-destructured options object is followed to the caller', () => {
  assert.deepEqual(describeRequests(':saveCustomer'), ['PUT /customers/*']);
});

test('a let variable extended with += yields one request per possible URL', () => {
  assert.deepEqual(describeRequests(':searchOrders'), ['GET /api/orders', 'GET /api/orders/archived']);
});

test('a condition that cannot be decided keeps both URLs', () => {
  assert.deepEqual(describeRequests(':loadEither'), ['GET /api/legacy/orders', 'GET /api/v2/orders']);
});

test('a class client built with its base URL is followed from the instance to the caller', () => {
  assert.deepEqual(describeRequests(':ApiClient.get'), []);
  assert.deepEqual(describeRequests(':loadDailyReport'), ['GET /api/reports/daily']);
});

test('a base URL assigned in the constructor is taken from the new expression', () => {
  assert.deepEqual(describeRequests(':sendFeedback'), ['POST /v2/feedback']);
});

test('an axios instance stored in a class field keeps its baseURL', () => {
  assert.deepEqual(describeRequests(':OrderService.list'), ['GET /api/orders']);
});

test('the rest of a destructured local object keeps the remaining options', () => {
  assert.deepEqual(describeRequests(':patchProfile'), ['PATCH /api/profile/*']);
});

test('a field name picked from a config object by an unknown key yields every candidate', () => {
  assert.deepEqual(describeRequests(':createOrderMutation'), ['mutation createRetailOrder', 'mutation createWholesaleOrder']);
});

test('a GraphQL document built from a parameter is sent by the caller with the argument filled in', () => {
  assert.deepEqual(describeRequests(':mutateDocument'), []);
  assert.deepEqual(describeRequests(':useArchive'), ['mutation archiveOrder']);
});

test('an axios instance called as a function reads url and method from its config', () => {
  assert.deepEqual(describeRequests(':loadAuditTrail'), ['GET /api/orders/*/audit']);
});

test('a URL returned by a helper function is worked out from the arguments', () => {
  assert.deepEqual(describeRequests(':loadPreview'), ['GET /api/preview']);
});

test('a name returned by a helper with an undecided condition yields both names', () => {
  assert.deepEqual(describeRequests(':useNoteSaver'), ['mutation updateOrderNote', 'mutation addOrderNote']);
});

test('nested fields are listed by their path, with fragments expanded', () => {
  const nestedFields = loadFixtureSnapshot().outbound_requests.flatMap((request) => (request.protocol === 'graphql' && request.from.endsWith(':createOrderMutation') ? (request.nested_fields ?? []) : []));

  assert.deepEqual([...new Set(nestedFields)].sort(), ['createRetailOrder.lines', 'createRetailOrder.lines.id', 'createWholesaleOrder.lines', 'createWholesaleOrder.lines.id']);
});

test('requests expanded from several candidate values are marked speculative', () => {
  const speculativeSources = new Set(loadFixtureSnapshot().outbound_requests.filter((request) => request.speculative === true).map((request) => request.from.split(':').pop()));

  assert.ok(speculativeSources.has('loadEither'));
  assert.ok(speculativeSources.has('createOrderMutation'));
  assert.ok(!speculativeSources.has('orderApi.update'));
  assert.ok(!speculativeSources.has('ORDERS'));
});
