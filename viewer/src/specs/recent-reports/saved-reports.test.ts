import { describe, expect, it } from 'vitest';
import { describeReportVersion, findLatestArchitecture, formatSavedAt, listChangeBadges, listOverviewRegions, parseSavedReports, type ReportSummary } from '../../start/saved-reports';

const NOW = 1_765_000_000;

const SUMMARY: ReportSummary = { frontendProjects: 1, backendProjects: 3, tables: 8, services: 17, entrypoints: 25, added: 2, modified: 0, removed: 1 };

describe('功能：最近開過的報告', () => {
  describe('規則：每份報告寫出多久以前做的，超過一週改寫日期', () => {
    it('20 秒前寫「剛剛」，30 小時前寫「昨天」，4 天前寫「4 天前」，30 天前寫月和日', () => {
      expect(formatSavedAt(NOW - 20, NOW)).toBe('剛剛');
      expect(formatSavedAt(NOW - 5 * 60, NOW)).toBe('5 分鐘前');
      expect(formatSavedAt(NOW - 3 * 3600, NOW)).toBe('3 小時前');
      expect(formatSavedAt(NOW - 30 * 3600, NOW)).toBe('昨天');
      expect(formatSavedAt(NOW - 4 * 86400, NOW)).toBe('4 天前');
      expect(formatSavedAt(NOW - 30 * 86400, NOW)).toMatch(/^\d{1,2}\/\d{1,2}$/);
    });
  });

  describe('規則：舊版 digua 做的報告會標出來，記得當初比什麼的才能重新分析', () => {
    it('一份舊的 7 號 MR 報告標成舊版，按重新分析會真的重跑，不拿快取', () => {
      const [report] = parseSavedReports(
        '[{"label":"mr-7","title":"!7 登入","architecture_only":false,"saved_at":1765000000,"outdated":true,"rerun":{"repository":"/work/shop","title":"!7 登入","base":"origin/main","head":"origin/login","merge_request":7,"force":false}}]',
      );

      expect(report?.outdated).toBe(true);
      expect(report?.rerun).toEqual({ repository: '/work/shop', title: '!7 登入', base: 'origin/main', head: 'origin/login', merge_request: 7, force: true });
    });
  });

  describe('規則：改動標籤只列有數量的種類，照新增、修改、刪除排', () => {
    it('新增 2、修改 0、刪除 1，只寫「新增 2」「刪除 1」', () => {
      expect(listChangeBadges(SUMMARY)).toEqual([
        { kind: 'added', label: '新增 2' },
        { kind: 'removed', label: '刪除 1' },
      ]);
    });
  });

  describe('規則：專案概況寫出前端、後端、資料庫、外部服務各有多少，資料取自最近一份系統架構報告', () => {
    it('較新的 dev 報告沒有數量，改用 main 那一份', () => {
      const reports = parseSavedReports(JSON.stringify([
        { label: 'mr-7', title: '!7', architecture_only: false, saved_at: 3, summary: null },
        { label: 'architecture-dev', title: '系統架構：dev', architecture_only: true, saved_at: 2, summary: null },
        { label: 'architecture-main', title: '系統架構：main', architecture_only: true, saved_at: 1, summary: { frontend_projects: 1, backend_projects: 3, tables: 8, services: 17, entrypoints: 25, added: 0, modified: 0, removed: 0 } },
      ]));

      expect(findLatestArchitecture(reports)?.label).toBe('architecture-main');
    });
  });

  describe('規則：專案概況寫出看的是哪個 branch、哪個 commit、哪一天', () => {
    it('寫成「develop 3ef91e9 · 2026-12-11」', () => {
      const committedAt = new Date(2026, 11, 11, 23, 23, 28).getTime() / 1000;
      const [report] = parseSavedReports(
        `[{"label":"architecture-origin-develop","title":"develop","architecture_only":true,"saved_at":1765000000,"head_branch":"origin/develop","head_sha":"3ef91e997abcdef","committed_at":${committedAt}}]`,
      );

      expect(report && describeReportVersion(report)).toBe('develop 3ef91e9 · 2026-12-11');
    });

    it('舊報告只有 commit，就只寫「ccc1234」', () => {
      const [report] = parseSavedReports('[{"label":"architecture-main","title":"main","architecture_only":true,"saved_at":1765000000,"head_sha":"ccc1234567"}]');

      expect(report && describeReportVersion(report)).toBe('ccc1234');
    });
  });

  describe('規則：專案概況的箭頭只連有東西的區', () => {
    it('沒有前端也沒有外部服務，只剩後端連到資料庫', () => {
      const regions = listOverviewRegions({ ...SUMMARY, frontendProjects: 0, services: 0 });

      expect(regions.map((region) => [region.key, region.linked])).toEqual([
        ['frontend', false],
        ['backend', false],
        ['database', true],
        ['external', false],
      ]);
    });

    it('四區都有東西，三個箭頭都畫', () => {
      expect(listOverviewRegions(SUMMARY).map((region) => region.linked)).toEqual([false, true, true, true]);
    });
  });
});
