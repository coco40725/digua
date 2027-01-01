import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadFixtureSnapshot } from '../../fixture-snapshot.ts';

describe('功能：找出頁面', () => {
  describe('規則：測試檔裡寫的 route 不算頁面', () => {
    test('測試裡的 `/test-only` 沒有出現在頁面清單', () => {
      const routes = loadFixtureSnapshot().symbols.flatMap((symbol) => (symbol.entrypoint === undefined ? [] : [symbol.entrypoint.route]));

      assert.ok(!routes.includes('/test-only'), routes.join(', '));
    });
  });
});
