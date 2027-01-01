import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import { useSetupChecks } from '../../composables/useSetupChecks';

const mounted: { unmount: () => void }[] = [];

function stubDoctor(bodies: string[]) {
  const requests: string[] = [];

  vi.stubGlobal('fetch', (path: string) => {
    requests.push(path);

    const body = bodies.shift() ?? '{"checks":[]}';

    return Promise.resolve(new Response(body, { status: 200 }));
  });

  return requests;
}

function mountChecks(locale: () => string) {
  let checks: ReturnType<typeof useSetupChecks> | undefined;
  const Host = defineComponent({
    setup() {
      checks = useSetupChecks(locale);

      return () => null;
    },
  });

  mounted.push(mount(Host));

  return checks as ReturnType<typeof useSetupChecks>;
}

describe('功能：檢查分析環境', () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
  });

  describe('規則：換畫面語言，環境清單的說明也跟著換', () => {
    it('從英文換成中文，提示變成「讓它可以寫入」', async () => {
      const english = JSON.stringify({ checks: [{ id: 'cache', name: 'cache folder', available: false, found: null, purpose: 'Reports are saved here.', hint: 'make it writable' }] });
      const chinese = JSON.stringify({ checks: [{ id: 'cache', name: '快取資料夾', available: false, found: null, purpose: '報告存在這裡。', hint: '讓它可以寫入' }] });
      const requests = stubDoctor([english, chinese]);
      const locale = ref('en');
      const checks = mountChecks(() => locale.value);

      await flushPromises();
      expect(checks.value[0]?.name).toBe('cache folder');

      locale.value = 'zh-TW';
      await nextTick();
      await flushPromises();

      expect(requests).toEqual(['/api/doctor', '/api/doctor']);
      expect(checks.value[0]?.hint).toBe('讓它可以寫入');
    });
  });

  describe('規則：拿不到環境清單時，什麼都不列', () => {
    it('舊版 serve 沒有這個功能，清單是空的', async () => {
      vi.stubGlobal('fetch', () => Promise.resolve(new Response('not found', { status: 404 })));

      const checks = mountChecks(() => 'en');

      await flushPromises();

      expect(checks.value).toEqual([]);
    });
  });
});
