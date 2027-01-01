import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { groupPaths } from '../../filter/path-groups';
import { parseViewData } from '../../view-data/parse-view-data';
import type { RawImpactPath } from '../../view-data/raw/impact-path';
import { buildReviewUnits, countCountedUnits } from '../../view-data/review-units';
import { describeUnitCaption, listUnitFacts } from '../../view-data/unit-summary';

const report = parseViewData(demoText);
const units = buildReviewUnits(report);

const editPage = units.page.find((unit) => unit.title === '/orders/:id/edit');

describe('功能：MR 審核的路徑', () => {
  describe('規則：頁面照走到的改動數排，改得多的在前面', () => {
    it('示範報告裡，`/orders/:id/edit` 走到的改動最多，排第一；數字跟說明文字一致', () => {
      const [first] = units.page;

      expect(first?.title).toBe('/orders/:id/edit');
      expect(first && listUnitFacts(first).map((fact) => fact.text)).toEqual([`${first?.changeKeys.length} 個改動`]);
      expect(first && describeUnitCaption(first)).toContain(`會走到 ${first?.changeKeys.length} 個改動`);
    });
  });

  describe('規則：測試檔裡宣告的路由排在最後，不算進頁面數', () => {
    it('測試檔的路由標成測試，頁面數不含它', () => {
      expect(units.page.at(-1)?.title).toBe('/*');
      expect(units.page.at(-1)?.isTest).toBe(true);
      expect(countCountedUnits(units.page)).toBe(units.page.length - 1);
    });
  });

  describe('規則：路徑分成 API 和畫面兩組，每條路徑自己一列', () => {
    it('示範報告的 `/orders/:id/edit` 只有 API 一組，每條路徑一列', () => {
      const groups = editPage ? groupPaths(editPage) : [];

      expect(groups.map((group) => group.label)).toEqual(['API']);
      expect(groups[0]?.clusters.every((cluster) => cluster.entries.length === 1)).toBe(true);
    });
  });

  describe('規則：頁面底下列出它打的每支 API，一路追到後端和資料表', () => {
    it('`/orders/:id/edit` 列出 `PUT /orders/{id}`、`Query.order`、`Mutation.updateOrder`', () => {
      const labels = editPage?.paths.map((path) => path.label) ?? [];

      expect(labels).toEqual(expect.arrayContaining(['PUT /orders/{id}', 'Query.order', 'Mutation.updateOrder']));
      expect(editPage?.paths.every((path) => path.routeKind === 'api')).toBe(true);
    });

    it('`PUT /orders/{id}` 這條路徑從前端元件走到後端，最後寫進資料表', () => {
      const put = editPage?.paths.find((path) => path.label === 'PUT /orders/{id}');
      const edgeKinds = new Set((put as RawImpactPath | undefined)?.edges?.map((edge) => edge.kind));

      expect(edgeKinds).toEqual(expect.objectContaining(new Set(['renders', 'requests', 'calls', 'writes'])));
      expect(put?.symbolIds.some((symbolId) => symbolId.startsWith('ts:'))).toBe(true);
      expect(put?.symbolIds.some((symbolId) => symbolId.startsWith('cs:'))).toBe(true);
    });
  });
});
