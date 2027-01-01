import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findEdge } from '../../fixture-snapshot.ts';

describe('功能：找出誰呼叫誰', () => {
  describe('規則：一般的呼叫會連到被呼叫的程式，包括別的專案；框架自己的方法不列', () => {
    test('訂單頁呼叫查訂單的 hook，記成直接呼叫', () => {
      const edge = findEdge('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage', 'ts:react-app/src/orders/useOrders.ts:useOrders');

      assert.deepEqual([edge?.kind, edge?.resolution], ['calls', 'exact']);
    });

    test('用 `@/` 別名 import 的表格元件，照樣連得到', () => {
      assert.equal(findEdge('ts:react-app/src/orders/OrdersPage.tsx:OrdersPage', 'ts:react-app/src/components/OrderTable.tsx:OrderTable')?.kind, 'renders');
    });
  });

  describe('規則：元件裡面再定義的函式，它的呼叫算在元件上', () => {
    test('儲存按鈕的處理函式呼叫更新訂單，連線從編輯頁出發', () => {
      assert.equal(findEdge('ts:react-app/src/orders/EditOrderPage.tsx:EditOrderPage', 'ts:react-app/src/api/orderApi.ts:orderApi.update')?.kind, 'calls');
    });
  });

  describe('規則：把函式當參數傳出去，也算用到那個函式', () => {
    test('表格把格式化函式交給 `map`，連得到格式化函式', () => {
      const edge = findEdge('ts:react-app/src/components/OrderTable.tsx:OrderTable', 'ts:react-app/src/orders/formatOrder.tsx:formatOrder');

      assert.deepEqual([edge?.kind, edge?.resolution], ['calls', 'delegate']);
    });
  });

  describe('規則：用到常數算引用，不算呼叫', () => {
    test('查訂單的 hook 用到 `gql` 查詢，連得到那份查詢', () => {
      assert.equal(findEdge('ts:react-app/src/orders/useOrders.ts:useOrders', 'ts:react-app/src/orders/queries.ts:ORDERS')?.resolution, 'exact');
    });

    test('查詢只是一般字串常數，傳給送出函式時也連得到', () => {
      assert.equal(findEdge('ts:react-app/src/orders/useCustomer.ts:useCustomer', 'ts:react-app/src/orders/customerQueries.ts:CUSTOMER_QUERY')?.resolution, 'exact');
    });
  });
});
