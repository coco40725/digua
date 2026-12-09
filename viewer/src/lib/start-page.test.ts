import { describe, expect, it } from 'vitest';
import {
  buildBranchJob,
  buildMergeRequestJob,
  selectServedView,
  describeForgeNotice,
  findDefaultHead,
  listStageSteps,
  parseAnalysisStatus,
  parseChangeListing,
  parseServeSession,
  type ChangeListing,
} from './start-page';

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

describe('哪個畫面', () => {
  it('帶 --report 開的 serve 永遠是 viewer', () => {
    const session = parseServeSession('{"start_page":false}');

    expect(selectServedView(session, '/start')).toBe('viewer');
  });

  it('起始頁模式：還沒有報告，或網址是 /start，就顯示起始頁', () => {
    const empty = parseServeSession('{"start_page":true,"report":null}');
    const opened = parseServeSession('{"start_page":true,"report":{"title":"#12 Add login"}}');

    expect(selectServedView(empty, '/')).toBe('start');
    expect(selectServedView(opened, '/')).toBe('viewer');
    expect(selectServedView(opened, '/start')).toBe('start');
    expect(opened.reportTitle).toBe('#12 Add login');
  });
});

describe('要分析的兩端', () => {
  it('PR 兩端都取 origin 上的 branch，標題帶編號', () => {
    const listing = parseChangeListing(LISTING_JSON);
    const job = buildMergeRequestJob('/repo/shop', listing, listing.mergeRequests[0]!);

    expect(job).toEqual({ repository: '/repo/shop', base: 'origin/main', head: 'origin/feature/login', merge_request: 12, title: '#12 Add login' });
  });

  it('GitLab 的 MR 編號寫成 !', () => {
    const listing = buildListing({ forge: 'gitlab', forgeTool: 'glab' });

    expect(buildMergeRequestJob('/repo', listing, listing.mergeRequests[0]!).title).toBe('!12 Add login');
  });

  it('自己挑的 branch 沒有 MR 編號，照原樣送出', () => {
    expect(buildBranchJob('/repo', 'feature-x', 'origin/main')).toEqual({ repository: '/repo', base: 'origin/main', head: 'feature-x', merge_request: null, title: 'origin/main → feature-x' });
  });

  it('預設的 head 是最近的、跟 base 不同名的 branch', () => {
    expect(findDefaultHead(['main', 'origin/main', 'origin/feature'], 'origin/main')).toBe('origin/feature');
    expect(findDefaultHead(['main'], 'main')).toBe('');
    expect(findDefaultHead(['feature'], null)).toBe('feature');
  });
});

describe('提示與進度', () => {
  it('沒裝 gh、gh 失敗、不是 GitHub/GitLab 各有自己的說明', () => {
    expect(describeForgeNotice(buildListing({}))).toBe('GitHub 上有 1 個開著的 PR。');
    expect(describeForgeNotice(buildListing({ forgeStatus: 'missing' }))).toContain('沒有裝 gh');
    expect(describeForgeNotice(buildListing({ forgeStatus: 'failed' }))).toContain('gh 列不出 PR');
    expect(describeForgeNotice(buildListing({ forge: 'other', forgeTool: null, forgeStatus: 'unsupported' }))).toContain('不是 GitHub 或 GitLab');
    expect(describeForgeNotice(buildListing({ forge: 'gitlab', mergeRequests: [] }))).toContain('沒有開著的 MR');
  });

  it('目前那一步之前的都算做完', () => {
    const states = listStageSteps('extract_base').map((step) => step.state);

    expect(states).toEqual(['done', 'done', 'current', 'waiting', 'waiting']);
    expect(listStageSteps(null).every((step) => step.state === 'waiting')).toBe(true);
  });

  it('失敗的分析帶著訊息', () => {
    const status = parseAnalysisStatus('{"state":"failed","title":"broken","message":"no-such-branch is not a commit"}');

    expect(status).toEqual({ state: 'failed', title: 'broken', stage: null, message: 'no-such-branch is not a commit', reused: false });
  });
});
