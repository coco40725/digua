import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findSymbol } from '../../fixture-snapshot.ts';

describe('功能：找出誰呼叫誰', () => {
  describe('規則：元件裡面再定義的函式，它的呼叫算在元件上', () => {
    test('儲存按鈕的處理函式不會自己列成一項', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/EditOrderPage.tsx:save'), undefined);
    });
  });

  describe('規則：載入檔案時就要計算的常數會列出來，只放固定值的不列', () => {
    test('用 `axios.create` 建好的常數會列出來', () => {
      assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:client')?.kind, 'function');
    });

    test('只放網址字串的常數不列', () => {
      assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:API_BASE'), undefined);
    });
  });

  describe('規則：前端的項目分得出元件和一般函式，名稱看得出在哪裡宣告', () => {
    test('大寫開頭、回傳畫面的訂單頁是元件', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage')?.kind, 'component');
    });

    test('查訂單的 hook 是函式', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/useOrders.ts:useOrders')?.kind, 'function');
    });

    test('小寫開頭的格式化函式就算回傳畫面，也是函式', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/formatOrder.tsx:formatOrder')?.kind, 'function');
    });

    test('用 `memo` 包起來的表格是元件，用變數的名稱', () => {
      assert.equal(findSymbol('ts:react-app/src/components/OrderTable.tsx:OrderTable')?.kind, 'component');
    });

    test('放在物件裡的函式，名稱寫成「物件.函式」', () => {
      assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:orderApi.update')?.kind, 'function');
      assert.equal(findSymbol('ts:react-app/src/api/orderApi.ts:orderApi.list')?.kind, 'function');
    });

    test('沒取名的預設匯出，名稱寫成 `default`', () => {
      assert.equal(findSymbol('ts:react-app/src/reports/ReportsPage.tsx:default')?.kind, 'component');
    });
  });
});
