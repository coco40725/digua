import { describe, expect, it } from 'vitest';
import { buildArchitectureJob, buildBranchJob, buildLinkJob, buildMergeRequestJob, describeForgeNotice, findDefaultHead, parseChangeListing, parseMergeRequestLookup, type ChangeListing } from '../../start/start-page';

const LISTING_JSON = JSON.stringify({
  forge: 'github',
  forge_tool: 'gh',
  forge_status: 'listed',
  forge_message: null,
  merge_requests: [{ number: 12, title: 'Add login', head: 'feature/login', base: 'main', author: 'coco' }],
  branches: ['origin/feature/login', 'origin/main', 'main'],
  default_base: 'origin/main',
});

const buildListing = (changes: Partial<ChangeListing>): ChangeListing => ({ ...parseChangeListing(LISTING_JSON), ...changes });

const lookup = parseMergeRequestLookup(
  JSON.stringify({
    repository: '/home/me/api',
    name: 'api',
    number: 7,
    title: '!7',
    base: null,
    base_note: '這台電腦沒有裝 glab',
    remote_ref: 'refs/merge-requests/7/head',
    head: 'refs/digua/merge-requests/7/head',
  }),
);

describe('功能：選要分析的 branch 或 MR', () => {
  describe('規則：預設要審的 branch 是最近的、跟 base 不同名的那一個', () => {
    it('base 是 `origin/main`，跳過 `main`，選 `origin/feature`；只有 `main` 時留空', () => {
      expect(findDefaultHead(['main', 'origin/main', 'origin/feature'], 'origin/main')).toBe('origin/feature');
      expect(findDefaultHead(['main'], 'main')).toBe('');
      expect(findDefaultHead(['feature'], null)).toBe('feature');
    });
  });

  describe('規則：自己挑兩個 branch 就能分析，不需要 MR', () => {
    it('挑 `feature-x` 比 `origin/main`，標題寫出這兩個名字，沒有編號', () => {
      expect(buildBranchJob('/repo', 'feature-x', 'origin/main')).toEqual({ repository: '/repo', base: 'origin/main', head: 'feature-x', merge_request: null, title: 'origin/main → feature-x' });
    });
  });

  describe('規則：從清單選 MR 或 PR，比的是 origin 上的 branch，標題帶編號', () => {
    it('選 GitHub 的 12 號 PR，拿 `origin/feature/login` 比 `origin/main`，標題是「#12 Add login」', () => {
      const listing = parseChangeListing(LISTING_JSON);
      const job = buildMergeRequestJob('/repo/shop', listing, listing.mergeRequests[0]!);

      expect(job).toEqual({ repository: '/repo/shop', base: 'origin/main', head: 'origin/feature/login', merge_request: 12, title: '#12 Add login' });
    });

    it('同一號在 GitLab 上，標題寫「!12 Add login」', () => {
      const listing = buildListing({ forge: 'gitlab', forgeTool: 'glab' });

      expect(buildMergeRequestJob('/repo', listing, listing.mergeRequests[0]!).title).toBe('!12 Add login');
    });
  });

  describe('規則：貼上 MR 連結，就會找到專案和 MR 的內容來分析', () => {
    it('7 號 MR 用抓下來的那一版分析，同時告訴伺服器去 origin 抓哪一份', () => {
      expect(buildLinkJob(lookup, 'origin/main')).toEqual({
        repository: '/home/me/api',
        base: 'origin/main',
        head: 'refs/digua/merge-requests/7/head',
        merge_request: 7,
        title: '!7',
        remote_ref: 'refs/merge-requests/7/head',
      });
    });
  });

  describe('規則：列不出 MR 時，畫面說清楚原因，讓人改挑 branch', () => {
    it('沒裝 `gh`、`gh` 失敗、origin 不是 GitHub 或 GitLab、沒有開著的 MR，各寫一句不同的說明', () => {
      expect(describeForgeNotice(buildListing({}))).toBe('GitHub 上有 1 個開著的 PR。');
      expect(describeForgeNotice(buildListing({ forgeStatus: 'missing' }))).toContain('沒有裝 gh');
      expect(describeForgeNotice(buildListing({ forgeStatus: 'failed' }))).toContain('gh 列不出 PR');
      expect(describeForgeNotice(buildListing({ forge: 'other', forgeTool: null, forgeStatus: 'unsupported' }))).toContain('不是 GitHub 或 GitLab');
      expect(describeForgeNotice(buildListing({ forge: 'gitlab', mergeRequests: [] }))).toContain('沒有開著的 MR');
    });
  });

  describe('規則：只看架構時選一個 branch 就好，不比對改動', () => {
    it('選 `origin/main`，標題是「系統架構：origin/main」', () => {
      expect(buildArchitectureJob('/home/me/api', 'origin/main')).toEqual({
        repository: '/home/me/api',
        base: 'origin/main',
        head: 'origin/main',
        merge_request: null,
        title: '系統架構：origin/main',
        architecture_only: true,
      });
    });
  });
});
