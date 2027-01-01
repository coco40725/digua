import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { parseViewData } from '../../view-data/parse-view-data';
import { listReviewChanges } from '../../view-data/review-changes';
import { buildReviewUnits } from '../../view-data/review-units';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const units = buildReviewUnits(report);

describe('功能：追出改動影響到哪裡', () => {
  describe('規則：同一個方法改了簽章，只算一筆改動，不拆成刪掉一個、新增一個', () => {
    it('同一個檔案裡同名方法一刪一增，合併成一筆「簽章改變」', () => {
      const loads = changes.filter((change) => change.name === 'OrderRepository.LoadAsync');

      expect(loads).toHaveLength(1);
      expect(loads[0]?.kind).toBe('signature');
      expect(loads[0]?.symbolIds).toHaveLength(2);
      expect(changes).toHaveLength(report.changes.length - 1);
    });

    it('簽章改變前後的兩條同名路徑，只留一條', () => {
      const labels = units.page[0]?.paths.map((path) => path.label) ?? [];

      expect(new Set(labels).size).toBe(labels.length);
    });
  });
});
