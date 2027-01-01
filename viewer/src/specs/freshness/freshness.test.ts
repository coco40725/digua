import { describe, expect, it } from 'vitest';
import { computeFreshnessDelay, describeFreshness, parseFreshness, type Freshness } from '../../start/freshness';

const RERUN = { repository: '/work/shop', title: 'develop → login', base: 'origin/develop', head: 'origin/login', merge_request: null };

function buildFreshness(fields: Record<string, unknown>): Freshness {
  return parseFreshness(JSON.stringify({ state: 'fresh', checking: false, enabled: true, interval_seconds: 300, outdated: false, rerun: RERUN, ...fields }));
}

describe('功能：跟 origin 比對', () => {
  describe('規則：origin 有新的 commit 時，寫出是哪個 branch、多了幾個', () => {
    it('寫「origin/develop 有 3 個新的 commit」', () => {
      const hint = describeFreshness(buildFreshness({ state: 'behind', branch: 'origin/develop', new_commits: 3 }));

      expect(hint).toMatchObject({ tone: 'notice', text: 'origin/develop 有 3 個新的 commit' });
    });

    it('7 號 MR 被強制推過，寫「跟報告分析的那一版不一樣了」', () => {
      expect(describeFreshness(buildFreshness({ state: 'behind', branch: '!7', new_commits: 0 }))?.text).toBe('!7 跟報告分析的那一版不一樣了');
    });
  });

  describe('規則：沒有新的 commit 就不出聲，比對失敗才寫不確定，並附原因', () => {
    it('連不到 origin，寫「不確定 origin 有沒有新的 commit」，提示裡有錯誤原因', () => {
      expect(describeFreshness(buildFreshness({ state: 'fresh' }))).toBeUndefined();
      expect(describeFreshness(buildFreshness({ state: 'unknown', error: null }))).toBeUndefined();
      expect(describeFreshness(buildFreshness({ state: 'unknown', error: 'Could not resolve host' }))).toEqual({
        tone: 'quiet',
        text: '不確定 origin 有沒有新的 commit',
        title: '跟 origin 比對失敗：Could not resolve host',
      });
    });

    it('提示寫上次失敗的時間，以及 30 秒後再試一次', () => {
      const hint = describeFreshness(buildFreshness({ state: 'unknown', error: 'Could not resolve host', checked_at: '2026-12-10T02:00:00Z', retry_in_seconds: 30 }));

      expect(hint?.title).toMatch(/^跟 origin 比對失敗：Could not resolve host\n上次在 .+ 失敗，30 秒後會再試一次$/);
    });
  });

  describe('規則：舊版 digua 做的報告，先提醒版本舊了', () => {
    it('origin 也有 2 個新 commit，畫面先寫「這份報告是舊版 digua 做的」', () => {
      expect(describeFreshness(buildFreshness({ state: 'behind', branch: 'origin/develop', new_commits: 2, outdated: true }))?.text).toBe('這份報告是舊版 digua 做的');
    });
  });

  describe('規則：重新分析一定真的重跑，跑完才重新載入報告', () => {
    it('重新分析不拿快取；舊報告沒記下當初比什麼，就不能重新分析', () => {
      expect(buildFreshness({}).rerun).toEqual({ ...RERUN, force: true });
      expect(buildFreshness({ rerun: null }).rerun).toBeNull();
    });
  });

  describe('規則：打開報告就比對一次，之後固定時間再比，設定關掉就不比', () => {
    it('正在比對時每 2 秒問一次，平常最多隔 1 分鐘問，關掉就不問', () => {
      expect(computeFreshnessDelay(buildFreshness({ checking: true }))).toBe(2_000);
      expect(computeFreshnessDelay(buildFreshness({ interval_seconds: 1 }))).toBe(2_000);
      expect(computeFreshnessDelay(buildFreshness({ interval_seconds: 300 }))).toBe(60_000);
      expect(computeFreshnessDelay(buildFreshness({ enabled: false, interval_seconds: null }))).toBeUndefined();
    });

    it('斷網時伺服器說 15 秒後再試，畫面就 15 秒後再問', () => {
      expect(computeFreshnessDelay(buildFreshness({ state: 'unknown', error: 'offline', retry_in_seconds: 15 }))).toBe(15_000);
      expect(computeFreshnessDelay(buildFreshness({ state: 'unknown', error: 'offline', retry_in_seconds: 0 }))).toBe(2_000);
    });
  });
});
