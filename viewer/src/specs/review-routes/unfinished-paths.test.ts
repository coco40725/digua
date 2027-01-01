import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import CanvasHeader from '../../components/CanvasHeader.vue';
import PathList from '../../components/PathList.vue';
import { useReviewState } from '../../composables/useReviewState';
import { i18n } from '../../i18n-plugin';
import { createViewData } from '../../test/view-data-fixtures';

class IdleWorker {
  postMessage(): void {}

  terminate(): void {}
}

const PATH_NOTE = '後端方法太多，沒有追完，後面可能還有改動和資料表';
const createPath = (label: string, truncated?: boolean) => ({ key: `page:/orders|api|${label}`, kind: 'api', label, change_keys: ['cs:Orders.Load'], symbol_ids: [], names: [label], edges: [], card_depths: {}, anchor_cards: [], collapse_cards: [], truncated });

function mountReview(paths: ReturnType<typeof createPath>[]) {
  const units = [{ key: 'page:/orders', kind: 'page', title: '/orders', is_test: false, change_keys: ['cs:Orders.Load'], tables: [], paths }];
  const Host = defineComponent({
    setup() {
      const state = useReviewState(createViewData({ review: { changes: [], units } }));

      state.mode.value = 'review';

      return () => h('div', [h(CanvasHeader), h(PathList)]);
    },
  });

  return mount(Host, { global: { plugins: [i18n] } });
}

describe('功能：MR 審核的路徑', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('規則：後端沒追完的路徑，清單和畫布上方都寫出來', () => {
    it('`/orders` 有兩條路徑，`Query.orders` 沒追完：只有它寫「沒有追完」，畫布上方寫 1 條', () => {
      vi.stubGlobal('Worker', IdleWorker);

      const wrapper = mountReview([createPath('Query.orders', true), createPath('Query.stock')]);
      const noted = wrapper.findAll('.path-item').filter((item) => item.text().includes(PATH_NOTE));

      expect(noted.map((item) => item.find('.path-name').text())).toEqual(['Query.orders']);
      expect(wrapper.find('.unfinished').text()).toBe('1 條路徑的後端方法太多，沒有追完');
      wrapper.unmount();
    });

    it('兩條都追完，就什麼都不寫', () => {
      vi.stubGlobal('Worker', IdleWorker);

      const wrapper = mountReview([createPath('Query.orders'), createPath('Query.stock', false)]);

      expect(wrapper.findAll('.path-item')).toHaveLength(2);
      expect(wrapper.text()).not.toContain('沒有追完');
      wrapper.unmount();
    });
  });
});
