import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { useFreshness } from '../../composables/useFreshness';

type Answer = { status: number; body: string };

const RERUN = { repository: '/work/shop', title: 'develop → login', base: 'origin/develop', head: 'origin/login', merge_request: null, force: true };
const FRESHNESS = JSON.stringify({ state: 'behind', checking: false, branch: 'origin/login', new_commits: 2, enabled: true, interval_seconds: 300, outdated: false, rerun: RERUN });
const mounted: { unmount: () => void }[] = [];

function stubServer(answers: Record<string, Answer[]>) {
  const requests: { path: string; method: string; body: string }[] = [];

  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const queue = answers[`${method} ${path}`] ?? [];
    const answer = queue.length > 1 ? queue.shift() : queue[0];

    requests.push({ path, method, body: typeof init.body === 'string' ? init.body : '' });

    return Promise.resolve(new Response(answer?.body ?? 'not found', { status: answer?.status ?? 404 }));
  });

  return requests;
}

function mountFreshness(reload: () => void) {
  let freshness: ReturnType<typeof useFreshness> | undefined;
  const Host = defineComponent({
    setup() {
      freshness = useFreshness(reload);

      return () => null;
    },
  });

  mounted.push(mount(Host));

  return freshness as ReturnType<typeof useFreshness>;
}

describe('功能：跟 origin 比對', () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('規則：重新分析一定真的重跑，跑完才重新載入報告', () => {
    it('還在跑時畫面不動，做完才重新載入一次', async () => {
      vi.useFakeTimers();

      const reload = vi.fn();
      const requests = stubServer({
        'POST /api/freshness': [{ status: 200, body: FRESHNESS }],
        'GET /api/analysis': [
          { status: 200, body: '{"state":"idle"}' },
          { status: 200, body: '{"state":"running","title":"t","stage":"compose"}' },
          { status: 200, body: '{"state":"finished","title":"t","reused":false}' },
        ],
        'POST /api/analysis': [{ status: 202, body: '{"state":"running","title":"t","stage":"fetch"}' }],
      });
      const watch = mountFreshness(reload);

      await flushPromises();
      await watch.startRerun();
      await flushPromises();

      expect(JSON.parse(requests.find((request) => request.method === 'POST' && request.path === '/api/analysis')?.body ?? '{}')).toEqual(RERUN);
      expect(watch.rerun.value?.state).toBe('running');
      expect(reload).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1_000);

      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('規則：重新分析取消或失敗時留在原本的報告，失敗會寫原因', () => {
    it('按取消，報告不動，沒有錯誤訊息', async () => {
      vi.useFakeTimers();

      const reload = vi.fn();
      const requests = stubServer({
        'POST /api/freshness': [{ status: 200, body: FRESHNESS }],
        'GET /api/analysis': [
          { status: 200, body: '{"state":"running","title":"t","stage":"extract_head"}' },
          { status: 200, body: '{"state":"canceled","title":"t"}' },
        ],
        'POST /api/analysis/cancel': [{ status: 200, body: '{"state":"running","title":"t","stage":"extract_head","canceling":true}' }],
      });
      const watch = mountFreshness(reload);

      await flushPromises();
      await watch.cancelRerun();

      expect(requests.at(-1)).toEqual({ path: '/api/analysis/cancel', method: 'POST', body: '{}' });
      expect(watch.rerun.value?.canceling).toBe(true);

      await vi.advanceTimersByTimeAsync(1_000);

      expect(watch.rerun.value?.state).toBe('canceled');
      expect(watch.rerunError.value).toBe('');
      expect(reload).not.toHaveBeenCalled();
    });

    it('抓 origin 失敗，畫面拿到「git fetch failed」，報告不動', async () => {
      const reload = vi.fn();

      stubServer({
        'POST /api/freshness': [{ status: 200, body: FRESHNESS }],
        'GET /api/analysis': [
          { status: 200, body: '{"state":"idle"}' },
          { status: 200, body: '{"state":"failed","title":"t","message":"git fetch failed"}' },
        ],
        'POST /api/analysis': [{ status: 202, body: '{"state":"running","title":"t","stage":"fetch"}' }],
      });

      const watch = mountFreshness(reload);

      await flushPromises();
      await watch.startRerun();
      await flushPromises();

      expect(watch.rerunError.value).toBe('git fetch failed');
      expect(reload).not.toHaveBeenCalled();
    });
  });

  describe('規則：打開報告就比對一次，之後固定時間再比，設定關掉就不比', () => {
    it('打開時送出一次比對；伺服器沒有這個功能，就什麼都不顯示', async () => {
      const requests = stubServer({ 'POST /api/freshness': [{ status: 404, body: 'not found' }] });
      const watch = mountFreshness(() => undefined);

      await flushPromises();

      expect(requests.filter((request) => request.path === '/api/freshness').map((request) => request.method)).toEqual(['POST']);
      expect(watch.freshness.value).toBeUndefined();
    });
  });
});
