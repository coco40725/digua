import { describe, expect, it } from 'vitest';
import type { ReviewUnit } from './review-units';
import { listUnitFacts } from './unit-summary';

const unit = (tables: ReviewUnit['tables'], isTest = false): ReviewUnit => ({ key: 'page:/orders', kind: 'page', title: '/orders', isTest, changeKeys: ['a', 'b', 'c'], tables, paths: [] });

describe('listUnitFacts', () => {
  it('清單上只標改動數，不管有沒有碰到或寫入資料表', () => {
    expect(listUnitFacts(unit([{ table: 'orders', operations: ['UPDATE'] }, { table: 'items', operations: ['SELECT'] }]))).toEqual([{ text: '3 個改動' }]);
    expect(listUnitFacts(unit([]))).toEqual([{ text: '3 個改動' }]);
  });

  it('測試路由只說不計入', () => {
    expect(listUnitFacts(unit([], true))).toEqual([{ text: '測試路由，不計入' }]);
  });
});
