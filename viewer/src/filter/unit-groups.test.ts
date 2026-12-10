import { describe, expect, it } from 'vitest';
import type { ReviewUnit } from '../view-data/review-units';
import { groupUnitsByRoute, listShownUnits } from './unit-groups';

const unit = (title: string): ReviewUnit => ({ key: title, kind: 'page', title, isTest: false, changeKeys: [], tables: [], paths: [] });
const listLabels = (titles: string[]) => groupUnitsByRoute(titles.map(unit))?.map((group) => `${group.label}: ${group.units.map((member) => member.title).join(', ')}`);

describe('頁面清單照路由前綴分群', () => {
  it('所有頁面共用的前綴不算，照下一段分組，保留原本的排序', () => {
    expect(listLabels(['/insight/report', '/insight', '/insight/compare', '/insight/compare/rolls/:rowKey', '/insight/patrol', '/insight/patrol/books', '/insight/report/rolls/:rowKey'])).toEqual([
      '/insight/report: /insight/report, /insight/report/rolls/:rowKey',
      '/insight: /insight',
      '/insight/compare: /insight/compare, /insight/compare/rolls/:rowKey',
      '/insight/patrol: /insight/patrol, /insight/patrol/books',
    ]);
  });

  it('頁面不多，或分完每組只有一頁，就不分群', () => {
    expect(listLabels(['/a', '/b', '/c'])).toBeUndefined();
    expect(listLabels(['/a', '/b', '/c', '/d', '/e', '/f', '/g'])).toBeUndefined();
  });

  it('每組先列前 5 個，選中的頁面排在後面也照樣列出', () => {
    const group = { key: 'g', label: '/x', units: ['/x/1', '/x/2', '/x/3', '/x/4', '/x/5', '/x/6', '/x/7'].map(unit) };

    expect(listShownUnits(group, false, undefined).map((member) => member.title)).toEqual(['/x/1', '/x/2', '/x/3', '/x/4', '/x/5']);
    expect(listShownUnits(group, false, '/x/7').map((member) => member.title).at(-1)).toBe('/x/7');
    expect(listShownUnits(group, true, undefined)).toHaveLength(7);
  });
});
