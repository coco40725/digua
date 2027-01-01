import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { useAgentFocus } from '../../composables/useAgentFocus';
import { createViewData } from '../../test/view-data-fixtures';

const mounted: { unmount: () => void }[] = [];

async function loadFocusProblem(focusText: string): Promise<string | undefined> {
  let bridge: ReturnType<typeof useAgentFocus> | undefined;
  const Host = defineComponent({
    setup() {
      bridge = useAgentFocus(createViewData({}), true);

      return () => null;
    },
  });

  vi.stubGlobal('fetch', () => Promise.resolve(new Response(focusText, { status: 200 })));
  mounted.push(mount(Host));
  await flushPromises();

  return bridge?.agentFocusProblem.value;
}

describe('功能：agent 聚焦', () => {
  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
  });

  describe('規則：聚焦檔讀不懂時，說出原因', () => {
    it('聚焦檔寫到一半就斷了，說出 JSON 哪裡壞了；版本是 2，說出只認得版本 1', async () => {
      await expect(loadFocusProblem('{"version": 1,')).resolves.toMatch(/^SyntaxError: /);
      await expect(loadFocusProblem('{"version":2,"name":"稽核","cards":[],"members":[],"selected":[]}')).resolves.toBe('Error: focus.json is not a focus of version 1');
    });

    it('沒有聚焦時不算問題', async () => {
      await expect(loadFocusProblem('null')).resolves.toBeUndefined();
    });
  });
});
