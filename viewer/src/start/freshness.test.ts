import { describe, expect, it } from 'vitest';
import { computeFreshnessDelay, describeFreshness, parseFreshness, type Freshness } from './freshness';

const RERUN = { repository: '/work/shop', title: 'develop → login', base: 'origin/develop', head: 'origin/login', merge_request: null };

function buildFreshness(fields: Record<string, unknown>): Freshness {
  return parseFreshness(JSON.stringify({ state: 'fresh', checking: false, enabled: true, interval_seconds: 300, outdated: false, rerun: RERUN, ...fields }));
}

describe('跟 origin 比對的結果', () => {
  it('origin 有新 commit 時講出 branch 和幾個', () => {
    const hint = describeFreshness(buildFreshness({ state: 'behind', branch: 'origin/develop', new_commits: 3 }));

    expect(hint).toMatchObject({ tone: 'notice', text: 'origin/develop 有 3 個新的 commit' });
  });

  it('branch 被改寫、多出 0 個 commit 時改說跟報告不一樣了', () => {
    expect(describeFreshness(buildFreshness({ state: 'behind', branch: '!7', new_commits: 0 }))?.text).toBe('!7 跟報告分析的那一版不一樣了');
  });

  it('沒有新 commit、還沒比過都不出聲；比對失敗才安靜地說不確定，原因放在提示裡', () => {
    expect(describeFreshness(buildFreshness({ state: 'fresh' }))).toBeUndefined();
    expect(describeFreshness(buildFreshness({ state: 'unknown', error: null }))).toBeUndefined();
    expect(describeFreshness(buildFreshness({ state: 'unknown', error: 'Could not resolve host' }))).toEqual({
      tone: 'quiet',
      text: '不確定 origin 有沒有新的 commit',
      title: '跟 origin 比對失敗：Could not resolve host',
    });
  });

  it('比對失敗時提示裡寫上次失敗的時間和多久之後再試', () => {
    const hint = describeFreshness(buildFreshness({ state: 'unknown', error: 'Could not resolve host', checked_at: '2026-12-10T02:00:00Z', retry_in_seconds: 30 }));

    expect(hint?.title).toMatch(/^跟 origin 比對失敗：Could not resolve host\n上次在 .+ 失敗，30 秒後會再試一次$/);
  });

  it('舊版 digua 做的報告先講版本，就算 origin 也有新 commit', () => {
    expect(describeFreshness(buildFreshness({ state: 'behind', branch: 'origin/develop', new_commits: 2, outdated: true }))?.text).toBe('這份報告是舊版 digua 做的');
  });

  it('重新分析的工作一定跳過快取；沒記下變更的舊報告沒有重新分析', () => {
    expect(buildFreshness({}).rerun).toEqual({ ...RERUN, force: true });
    expect(buildFreshness({ rerun: null }).rerun).toBeNull();
  });

  it('比對中兩秒問一次，平常照伺服器的間隔但最多等一分鐘，關掉就不問', () => {
    expect(computeFreshnessDelay(buildFreshness({ checking: true }))).toBe(2_000);
    expect(computeFreshnessDelay(buildFreshness({ interval_seconds: 1 }))).toBe(2_000);
    expect(computeFreshnessDelay(buildFreshness({ interval_seconds: 300 }))).toBe(60_000);
    expect(computeFreshnessDelay(buildFreshness({ enabled: false, interval_seconds: null }))).toBeUndefined();
  });

  it('比對失敗時照伺服器說的重試時間再問，不等整個間隔', () => {
    expect(computeFreshnessDelay(buildFreshness({ state: 'unknown', error: 'offline', retry_in_seconds: 15 }))).toBe(15_000);
    expect(computeFreshnessDelay(buildFreshness({ state: 'unknown', error: 'offline', retry_in_seconds: 0 }))).toBe(2_000);
  });
});
