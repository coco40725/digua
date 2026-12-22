import { describe, expect, it } from 'vitest';
import {
  buildArchitectureJob,
  buildBranchJob,
  buildLinkJob,
  buildMergeRequestJob,
  selectServedView,
  describeForgeNotice,
  findDefaultHead,
  listExtractSteps,
  listStageSteps,
  parseAnalysisStatus,
  parseChangeListing,
  parseServeSession,
  parseMergeRequestLookup,
  parseUntrustedRepository,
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
    const opened = parseServeSession('{"start_page":true,"report":{"title":"#12 Add login","project":"shop"}}');

    expect(selectServedView(empty, '/')).toBe('start');
    expect(selectServedView(opened, '/')).toBe('viewer');
    expect(selectServedView(opened, '/start')).toBe('start');
    expect(selectServedView(opened, '/start/')).toBe('start');
    expect(opened.reportTitle).toBe('#12 Add login');
    expect(opened.projectName).toBe('shop');
  });

  it('session 帶回這份報告比的 branch，去掉 origin/ 開頭；舊版 serve 沒給就是 null', () => {
    const branches = parseServeSession('{"start_page":true,"report":{"title":"系統架構：origin/develop","project":"ims","base":"origin/develop","head":"origin/develop"}}');
    const older = parseServeSession('{"start_page":true,"report":{"title":"#12 Add login","project":"shop"}}');

    expect(branches.headBranch).toBe('develop');
    expect(branches.baseBranch).toBe('develop');
    expect(older.headBranch).toBeNull();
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

    expect(status).toEqual({ state: 'failed', title: 'broken', stage: null, steps: [], step: null, message: 'no-such-branch is not a commit', reused: false, architectureOnly: false, canceling: false });
  });

  it('正在取消的分析還算在跑', () => {
    const status = parseAnalysisStatus('{"state":"running","title":"orders","stage":"extract_head","canceling":true}');

    expect(status).toMatchObject({ state: 'running', canceling: true });
  });
});

describe('git 不信任的 repo', () => {
  it('伺服器回的 repo 根目錄和原因都留著', () => {
    const body = JSON.stringify({ untrusted_repository: '/mnt/d/shop', message: '擁有者不是你' });

    expect(parseUntrustedRepository(body)).toEqual({ path: '/mnt/d/shop', message: '擁有者不是你' });
  });

  it('沒有 untrusted_repository 的回應不是信任問題', () => {
    expect(parseUntrustedRepository('{"message":"x"}')).toBeNull();
  });
});

describe('貼 MR 連結', () => {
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

  it('伺服器回的欄位換成畫面用的名字，沒查到的 base 是 null', () => {
    expect(lookup.base).toBeNull();
    expect(lookup.baseNote).toBe('這台電腦沒有裝 glab');
    expect(lookup.remoteRef).toBe('refs/merge-requests/7/head');
  });

  it('分析時 head 用抓下來的本機 ref，另外帶 origin 上的 ref 讓伺服器去抓', () => {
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

describe('只看架構', () => {
  it('同一個 branch 當 base 和 head，標成只看架構', () => {
    expect(buildArchitectureJob('/home/me/api', 'origin/main')).toEqual({
      repository: '/home/me/api',
      base: 'origin/main',
      head: 'origin/main',
      merge_request: null,
      title: '系統架構：origin/main',
      architecture_only: true,
    });
  });

  it('讀程式那一步帶著子步驟，正在跑的之前都算做完', () => {
    const status = parseAnalysisStatus('{"state":"running","title":"系統架構：main","stage":"extract_head","steps":["export","csharp","typescript"],"step":"csharp","architecture_only":true}');
    const substeps = listExtractSteps(status.steps, status.step);

    expect(substeps.map((step) => step.label)).toEqual(['匯出這個版本的檔案', '跑 C# extractor（會先 build 專案）', '跑 TypeScript extractor']);
    expect(substeps.map((step) => step.state)).toEqual(['done', 'current', 'waiting']);
  });

  it('沒帶子步驟的狀態列不出子步驟', () => {
    const status = parseAnalysisStatus('{"state":"running","title":"main → feature","stage":"resolve"}');

    expect(listExtractSteps(status.steps, status.step)).toEqual([]);
  });

  it('進度不列讀 base 那一步，讀到程式時前兩步算做完', () => {
    const status = parseAnalysisStatus('{"state":"running","title":"系統架構：main","stage":"extract_head","architecture_only":true}');
    const steps = listStageSteps(status.stage, status.architectureOnly);

    expect(steps.map((step) => step.key)).toEqual(['fetch', 'resolve', 'extract_head', 'compose']);
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'waiting']);
  });
});
