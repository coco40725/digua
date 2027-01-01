import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findSymbol } from '../../fixture-snapshot.ts';

describe('功能：前端請求對到後端 API', () => {
  describe('規則：沒加 `gql` 標記的 GraphQL 字串也認得，一般文字不會誤認', () => {
    test('用 `gql` 寫的查詢常數，列成 GraphQL 查詢', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/queries.ts:ORDERS')?.kind, 'operation');
    });

    test('沒加標記的查詢常數，也列成 GraphQL 查詢', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/customerQueries.ts:CUSTOMER_QUERY')?.kind, 'operation');
    });

    test('說明文字不會列成 GraphQL 查詢', () => {
      assert.equal(findSymbol('ts:react-app/src/orders/customerQueries.ts:HELP_TEXT'), undefined);
    });
  });
});
