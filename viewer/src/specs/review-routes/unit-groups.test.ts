import { describe, expect, it } from 'vitest';
import type { ReviewUnit } from '../../view-data/review-units';
import { groupUnitsByRoute, listShownUnits } from '../../filter/unit-groups';

const unit = (title: string): ReviewUnit => ({ key: title, kind: 'page', title, isTest: false, changeKeys: [], tables: [], paths: [] });
const listLabels = (titles: string[]) => groupUnitsByRoute(titles.map(unit))?.map((group) => `${group.label}: ${group.units.map((member) => member.title).join(', ')}`);

describe('功能：MR 審核的路徑', () => {
  describe('規則：頁面很多時照網址分組，每組先列 5 個', () => {
    it('大家共用的開頭不算，照下一段分組，順序不變', () => {
      expect(listLabels(['/insight/report', '/insight', '/insight/compare', '/insight/compare/rolls/:rowKey', '/insight/patrol', '/insight/patrol/books', '/insight/report/rolls/:rowKey'])).toEqual([
        '/insight/report: /insight/report, /insight/report/rolls/:rowKey',
        '/insight: /insight',
        '/insight/compare: /insight/compare, /insight/compare/rolls/:rowKey',
        '/insight/patrol: /insight/patrol, /insight/patrol/books',
      ]);
    });

    it('頁面不多，或分完每組只剩一頁，就不分組', () => {
      expect(listLabels(['/a', '/b', '/c'])).toBeUndefined();
      expect(listLabels(['/a', '/b', '/c', '/d', '/e', '/f', '/g'])).toBeUndefined();
    });

    it('每組先列 5 個，選中的頁面排在後面也列得出來', () => {
      const group = { key: 'g', label: '/x', units: ['/x/1', '/x/2', '/x/3', '/x/4', '/x/5', '/x/6', '/x/7'].map(unit) };

      expect(listShownUnits(group, false, undefined).map((member) => member.title)).toEqual(['/x/1', '/x/2', '/x/3', '/x/4', '/x/5']);
      expect(listShownUnits(group, false, '/x/7').map((member) => member.title).at(-1)).toBe('/x/7');
      expect(listShownUnits(group, true, undefined)).toHaveLength(7);
    });
  });
});
