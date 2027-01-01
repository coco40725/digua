import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import SourcePreview from '../../components/SourcePreview.vue';
import { useReviewState } from '../../composables/useReviewState';
import { i18n } from '../../i18n-plugin';
import { createViewData } from '../../test/view-data-fixtures';

class IdleWorker {
  postMessage(): void {}

  terminate(): void {}
}

const FILE_LINES = ['class OrderService', '{', '  void Load()', '  {', '  }', '}'];
const mounted: { unmount: () => void }[] = [];

function stubSourceServer(): void {
  vi.stubGlobal('fetch', (_path: string, init: RequestInit) => {
    const wanted = JSON.parse(String(init.body)) as { path: string; start_line?: number; end_line?: number };
    const start = wanted.start_line ?? 1;
    const end = wanted.end_line ?? FILE_LINES.length;
    const snippet = { path: wanted.path, start_line: start, end_line: end, total_lines: FILE_LINES.length, truncated: false, lines: FILE_LINES.slice(start - 1, end) };

    return Promise.resolve(new Response(JSON.stringify(snippet), { status: 200 }));
  });
}

async function mountPreview(path: string, served: boolean) {
  const Host = defineComponent({
    setup() {
      const state = useReviewState(createViewData({}));

      state.served.value = served;

      return () => h(SourcePreview, { sectionId: 'source', path, startLine: 3, endLine: 5 });
    },
  });
  const wrapper = mount(Host, { global: { plugins: [i18n] } });

  mounted.push(wrapper);
  await flushPromises();

  return wrapper;
}

describe('功能：詳細資料', () => {
  beforeEach(() => {
    stubSourceServer();
    vi.stubGlobal('Worker', IdleWorker);
    URL.createObjectURL = () => 'blob:idle';
    Element.prototype.scrollIntoView = () => undefined;
  });

  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
  });

  describe('規則：用 `digua serve` 打開報告時，方法的細節看得到原始碼，可以切成整個檔案並標出那個方法', () => {
    it('`Load` 在第 3 到 5 行，先只列這三行；切成完整檔案列出 6 行，標出第 3 到 5 行', async () => {
      const preview = await mountPreview('src/OrderService.cs', true);

      expect(preview.findAll('.line-no').map((line) => line.text())).toEqual(['3', '4', '5']);
      expect(preview.findAll('.source-line.highlighted')).toHaveLength(0);

      await preview.findAll('button').find((button) => button.text() === '看完整檔案')?.trigger('click');
      await flushPromises();

      expect(preview.findAll('.line-no').map((line) => line.text())).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(preview.findAll('.source-line.highlighted .line-no').map((line) => line.text())).toEqual(['3', '4', '5']);
    });

    it('直接打開報告檔時，沒有原始碼這一段', async () => {
      const preview = await mountPreview('src/Offline.cs', false);

      expect(preview.find('.detail-section').exists()).toBe(false);
    });
  });
});
