import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadFixtureSnapshot } from '../../fixture-snapshot.ts';
import { extractInlineProject } from '../../inline-snapshot.ts';

function describeRequests(fromSuffix: string): string[] {
  return loadFixtureSnapshot()
    .outbound_requests.filter((request) => request.from.endsWith(fromSuffix))
    .map((request) => (request.protocol === 'http' ? `${request.method} ${request.path}` : `${request.operation} ${request.root_fields.join(',')}`));
}

describe('功能：讀不到的地方照實寫出來', () => {
  describe('規則：前端的網址算不出來時，標成讀不到，不會列成請求', () => {
    test('打目前頁面的網址，執行時才知道是什麼', () => {
      const dynamic = loadFixtureSnapshot().unresolved.filter((entry) => entry.reason === 'dynamic').map((entry) => entry.from);

      assert.deepEqual(describeRequests(':orderApi.ping'), []);
      assert.deepEqual(dynamic, ['ts:react-app/src/api/orderApi.ts:orderApi.ping']);
    });
  });

  describe('規則：GraphQL 查詢的內容讀不懂時，標成讀不到，不會列成請求', () => {
    test('訂單查詢少了一個右大括號：標成讀不到；隔壁寫對的客戶查詢照列', () => {
      const snapshot = extractInlineProject({
        'src/queries.ts': `
import { gql } from 'graphql-tag';

export function loadOrders() {
  return gql\`query { orders { id }\`;
}

export function loadCustomer() {
  return gql\`query { customer { id } }\`;
}
`,
      });
      const unresolved = snapshot.unresolved.map((entry) => `${entry.from.split(':').pop()} ${entry.reason} ${entry.detail}`);
      const requested = snapshot.outbound_requests.map((request) => request.from.split(':').pop());

      assert.deepEqual(unresolved, ['loadOrders dynamic GraphQL document could not be parsed']);
      assert.deepEqual(requested, ['loadCustomer']);
    });
  });
});
