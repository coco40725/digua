import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick } from 'vue';
import { useLayoutPrefs } from '../../composables/useLayoutPrefs';
import { isTerminalShortcut, useTerminalDock, type TerminalDock } from '../../composables/useTerminalDock';

const openedUrls: string[] = [];
const mounted: { unmount: () => void }[] = [];

class FakeSocket {
  readyState = 0;
  binaryType = 'blob';
  onmessage = null;
  onclose = null;

  constructor(url: string) {
    openedUrls.push(url);
  }

  send(): void {}

  close(): void {}
}

function mountDock(enabled: boolean) {
  let dock: TerminalDock | undefined;
  let layout: ReturnType<typeof useLayoutPrefs> | undefined;
  const Host = defineComponent({
    setup() {
      layout = useLayoutPrefs();
      dock = useTerminalDock(enabled, layout);

      return () => null;
    },
  });
  const wrapper = mount(Host);

  mounted.push(wrapper);

  return { wrapper, dock: dock as TerminalDock, layout: layout as ReturnType<typeof useLayoutPrefs> };
}

const pressShortcut = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', key: '`', ctrlKey: true }));

describe('功能：終端機面板', () => {
  beforeEach(() => {
    openedUrls.length = 0;
    localStorage.clear();
    document.body.innerHTML = '<script id="digua-terminal-token" type="text/plain">t0k3n</script>';
    vi.stubGlobal('WebSocket', FakeSocket);
  });

  afterEach(() => {
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  describe('規則：用 `digua serve` 打開報告，終端機就在右邊，直接可以打字', () => {
    it('第一次打開，面板展開在右邊，已經連線', () => {
      const { dock } = mountDock(true);

      expect(dock.available.value).toBe(true);
      expect(dock.shown.value).toBe(true);
      expect(dock.side.value).toBe('right');
      expect(openedUrls).toHaveLength(1);
    });
  });

  describe('規則：終端機停在右邊或下面、有沒有收起來，下次打開都記得', () => {
    it('上次收在下面，這次打開不連線，按 Ctrl+` 才展開並連線', async () => {
      localStorage.setItem('digua.layout.v3', JSON.stringify({ terminalCollapsed: true, terminalDock: 'bottom' }));
      const { dock, layout } = mountDock(true);

      expect(dock.shown.value).toBe(false);
      expect(dock.side.value).toBe('bottom');
      expect(openedUrls).toHaveLength(0);

      pressShortcut();
      await nextTick();

      expect(dock.shown.value).toBe(true);
      expect(dock.focusRequests.value).toBe(1);
      expect(openedUrls).toHaveLength(1);
      expect(JSON.parse(localStorage.getItem('digua.layout.v3') ?? '{}')).toMatchObject({ terminalCollapsed: false, terminalDock: 'bottom' });

      dock.collapse();
      expect(layout.terminalCollapsed.value).toBe(true);
    });
  });

  describe('規則：Ctrl+` 打開或收起終端機，其他組合鍵不算', () => {
    it('只按 `、Ctrl+Alt+`，或放開按鍵時，都不會觸發', () => {
      expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote', ctrlKey: true }))).toBe(true);
      expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote', ctrlKey: true, altKey: true }))).toBe(false);
      expect(isTerminalShortcut(new KeyboardEvent('keyup', { code: 'Backquote', ctrlKey: true }))).toBe(false);
      expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote' }))).toBe(false);
    });
  });

  describe('規則：不是 `digua serve` 的主視窗就沒有終端機', () => {
    it('在別的視窗按 Ctrl+`，沒有面板，也沒有連線', () => {
      const { dock } = mountDock(false);

      pressShortcut();

      expect(dock.available.value).toBe(false);
      expect(dock.shown.value).toBe(false);
      expect(openedUrls).toHaveLength(0);
    });
  });
});
