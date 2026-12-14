import { describe, expect, it } from 'vitest';
import { describeReportVersion, filterProjects, findLatestArchitecture, formatSavedAt, listChangeBadges, listOverviewRegions, parseSavedReports, type ReportSummary } from './saved-reports';

const NOW = 1_765_000_000;

describe('最近開過的報告', () => {
  it('伺服器回的欄位換成畫面用的名字', () => {
    const reports = parseSavedReports('[{"label":"architecture-main","title":"系統架構：main","architecture_only":true,"saved_at":1765000000}]');

    expect(reports).toEqual([{ label: 'architecture-main', title: '系統架構：main', architectureOnly: true, savedAt: 1_765_000_000, headBranch: null, headSha: '', committedAt: null, summary: null, outdated: false, rerun: null }]);
  });

  it('舊版 digua 做的報告標出來，記得分析哪段變更的才能重新分析，而且一定跳過快取', () => {
    const [report] = parseSavedReports(
      '[{"label":"mr-7","title":"!7 登入","architecture_only":false,"saved_at":1765000000,"outdated":true,"rerun":{"repository":"/work/shop","title":"!7 登入","base":"origin/main","head":"origin/login","merge_request":7,"force":false}}]',
    );

    expect(report?.outdated).toBe(true);
    expect(report?.rerun).toEqual({ repository: '/work/shop', title: '!7 登入', base: 'origin/main', head: 'origin/login', merge_request: 7, force: true });
  });

  it('時間寫成多久以前，一週以上寫日期', () => {
    expect(formatSavedAt(NOW - 20, NOW)).toBe('剛剛');
    expect(formatSavedAt(NOW - 5 * 60, NOW)).toBe('5 分鐘前');
    expect(formatSavedAt(NOW - 3 * 3600, NOW)).toBe('3 小時前');
    expect(formatSavedAt(NOW - 30 * 3600, NOW)).toBe('昨天');
    expect(formatSavedAt(NOW - 4 * 86400, NOW)).toBe('4 天前');
    expect(formatSavedAt(NOW - 30 * 86400, NOW)).toMatch(/^\d{1,2}\/\d{1,2}$/);
  });
});

describe('專案概況的版本', () => {
  it('寫 branch、短 sha 和 commit 日期，branch 拿掉 origin/', () => {
    const committedAt = new Date(2026, 11, 11, 23, 23, 28).getTime() / 1000;
    const [report] = parseSavedReports(
      `[{"label":"architecture-origin-develop","title":"develop","architecture_only":true,"saved_at":1765000000,"head_branch":"origin/develop","head_sha":"3ef91e997abcdef","committed_at":${committedAt}}]`,
    );

    expect(report && describeReportVersion(report)).toBe('develop 3ef91e9 · 2026-12-11');
  });

  it('舊報告沒有 branch 和 commit 時間時，只寫拿得到的部分', () => {
    const [report] = parseSavedReports('[{"label":"architecture-main","title":"main","architecture_only":true,"saved_at":1765000000,"head_sha":"ccc1234567"}]');

    expect(report && describeReportVersion(report)).toBe('ccc1234');
  });
});

describe('找專案', () => {
  const projects = [
    { name: 'controlpanelapi', path: '/mnt/d/bw_workspace/controlpanelapi' },
    { name: 'digua', path: '/home/me/coco_woarkspace/digua' },
  ];

  it('名字或路徑有打的字就留下，不分大小寫', () => {
    expect(filterProjects(projects, 'PANEL').map((project) => project.name)).toEqual(['controlpanelapi']);
    expect(filterProjects(projects, 'coco_').map((project) => project.name)).toEqual(['digua']);
  });

  it('沒打字就全部列出', () => {
    expect(filterProjects(projects, '  ')).toHaveLength(2);
  });
});

const SUMMARY: ReportSummary = { frontendProjects: 1, backendProjects: 3, tables: 8, services: 17, entrypoints: 25, added: 2, modified: 0, removed: 1 };

describe('報告的規模與改動', () => {
  it('改動標籤只列有數量的種類，順序是新增、修改、刪除', () => {
    expect(listChangeBadges(SUMMARY)).toEqual([
      { kind: 'added', label: '新增 2' },
      { kind: 'removed', label: '刪除 1' },
    ]);
  });

  it('箭頭只畫在兩端都有東西的地方：沒有前端就不畫前端到後端', () => {
    const regions = listOverviewRegions({ ...SUMMARY, frontendProjects: 0, services: 0 });

    expect(regions.map((region) => [region.key, region.linked])).toEqual([
      ['frontend', false],
      ['backend', false],
      ['database', true],
      ['external', false],
    ]);
  });

  it('前後端都有時，前端連到後端，後端分叉到資料庫和外部服務', () => {
    expect(listOverviewRegions(SUMMARY).map((region) => region.linked)).toEqual([false, true, true, true]);
  });

  it('專案概況用最近一份有摘要的架構報告，舊的沒有摘要就跳過', () => {
    const reports = parseSavedReports(JSON.stringify([
      { label: 'mr-7', title: '!7', architecture_only: false, saved_at: 3, summary: null },
      { label: 'architecture-dev', title: '系統架構：dev', architecture_only: true, saved_at: 2, summary: null },
      { label: 'architecture-main', title: '系統架構：main', architecture_only: true, saved_at: 1, summary: { frontend_projects: 1, backend_projects: 3, tables: 8, services: 17, entrypoints: 25, added: 0, modified: 0, removed: 0 } },
    ]));

    expect(findLatestArchitecture(reports)?.label).toBe('architecture-main');
  });
});
