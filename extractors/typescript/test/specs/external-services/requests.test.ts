import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadFixtureSnapshot } from '../../fixture-snapshot.ts';

function describeRequests(fromSuffix: string): string[] {
  return loadFixtureSnapshot()
    .outbound_requests.filter((request) => request.from.endsWith(fromSuffix))
    .map((request) => (request.protocol === 'http' ? `${request.method} ${request.path}` : `${request.operation} ${request.root_fields.join(',')}`));
}

describe('功能：找出外部服務', () => {
  describe('規則：前端寫死主機的請求會列成外部服務，打自己後端的不列', () => {
    test('用完整網址查訂單，兩邊各有一筆，都不含 `?all=1`', () => {
      const externalTargets = loadFixtureSnapshot().external_calls.filter((call) => call.from.endsWith(':orderApi.list')).map((call) => `${call.service} ${call.target}`);

      assert.deepEqual(describeRequests(':orderApi.list'), ['GET /api/orders']);
      assert.deepEqual(externalTargets, ['shop.example.com GET https://shop.example.com/api/orders']);
    });
  });
});
