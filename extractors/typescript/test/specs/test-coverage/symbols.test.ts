import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findSymbol, loadFixtureSnapshot } from '../../fixture-snapshot.ts';

describe('功能：測試覆蓋', () => {
  describe('規則：測試專案和測試檔也會讀，看得出測到哪些程式', () => {
    test('測試檔整個算一項，裡面的輔助函式另外列', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.test.tsx:renderOrdersPage')?.kind, 'function');
      assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.test.tsx:(file)')?.kind, 'function');
    });

    test('訂單頁的測試檔連到訂單頁', () => {
      const targets = loadFixtureSnapshot().edges.filter((edge) => edge.from === 'ts:react-app/src/orders/OrdersPage.test.tsx:(file)').map((edge) => edge.to);

      assert.ok(targets.includes('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage'), targets.join(', '));
    });
  });
});
