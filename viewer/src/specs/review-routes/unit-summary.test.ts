import { describe, expect, it } from 'vitest';
import type { ReviewUnit } from '../../view-data/review-units';
import { listUnitFacts } from '../../view-data/unit-summary';

const unit = (tables: ReviewUnit['tables'], isTest = false): ReviewUnit => ({ key: 'page:/orders', kind: 'page', title: '/orders', isTest, changeKeys: ['a', 'b', 'c'], tables, paths: [] });

describe('功能：MR 審核的路徑', () => {
  describe('規則：頁面照走到的改動數排，改得多的在前面', () => {
    it('清單只標「幾個改動」，碰沒碰到資料表都一樣寫法', () => {
      expect(listUnitFacts(unit([{ table: 'orders', operations: ['UPDATE'] }, { table: 'items', operations: ['SELECT'] }]))).toEqual([{ text: '3 個改動' }]);
      expect(listUnitFacts(unit([]))).toEqual([{ text: '3 個改動' }]);
    });
  });

  describe('規則：測試檔裡宣告的路由排在最後，不算進頁面數', () => {
    it('測試路由那一列寫「測試路由，不計入」', () => {
      expect(listUnitFacts(unit([], true))).toEqual([{ text: '測試路由，不計入' }]);
    });
  });
});
