import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import { useSetupChecks } from './useSetupChecks';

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

describe('起始頁向伺服器要環境清單', () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
  });

  it('打開時要一次，換語言再要一次，拿到伺服器照新語言寫的說明', async () => {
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

  it('伺服器沒有這支 API 時什麼都不列', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('not found', { status: 404 })));

    const checks = mountChecks(() => 'en');

    await flushPromises();

    expect(checks.value).toEqual([]);
  });
});
