import { describe, expect, it } from 'vitest';
import type { ReviewUnit } from './review-units';
import { listUnitFacts } from './unit-summary';

const unit = (tables: ReviewUnit['tables'], isTest = false): ReviewUnit => ({ key: 'page:/orders', kind: 'page', title: '/orders', isTest, changeKeys: ['a', 'b', 'c'], tables, paths: [] });

describe('listUnitFacts', () => {
  it('改動數和資料表分成兩個標籤，寫入的標成寫入', () => {
    expect(listUnitFacts(unit([{ table: 'orders', operations: ['UPDATE'] }, { table: 'items', operations: ['SELECT'] }]))).toEqual([
      { text: '3 個改動' },
      { text: '寫入 1 張表', tone: 'write' },
    ]);
  });

  it('只讀的表不標寫入', () => {
    expect(listUnitFacts(unit([{ table: 'items', operations: ['SELECT'] }]))).toEqual([{ text: '3 個改動' }, { text: '只讀 1 張表' }]);
  });

  it('測試路由只說不計入', () => {
    expect(listUnitFacts(unit([], true))).toEqual([{ text: '測試路由，不計入' }]);
  });
});
