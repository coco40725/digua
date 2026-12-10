import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick } from 'vue';
import { useLayoutPrefs } from './useLayoutPrefs';
import { isTerminalShortcut, useTerminalDock, type TerminalDock } from './useTerminalDock';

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

describe('終端機面板的停靠', () => {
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

  it('serve 打開的頁面預設展開、靠右，一打開就連線', () => {
    const { dock } = mountDock(true);

    expect(dock.available.value).toBe(true);
    expect(dock.shown.value).toBe(true);
    expect(dock.side.value).toBe('right');
    expect(openedUrls).toHaveLength(1);
  });

  it('不是 serve 的主視窗就不顯示，也不連線，按快捷鍵沒反應', () => {
    const { dock } = mountDock(false);

    pressShortcut();

    expect(dock.available.value).toBe(false);
    expect(dock.shown.value).toBe(false);
    expect(openedUrls).toHaveLength(0);
  });

  it('上次收起來的話，等使用者打開才連線；Ctrl+` 切換並記住', async () => {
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

  it('快捷鍵只認 Ctrl+`，不吃 Alt、Cmd 組合', () => {
    expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote', ctrlKey: true }))).toBe(true);
    expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote', ctrlKey: true, altKey: true }))).toBe(false);
    expect(isTerminalShortcut(new KeyboardEvent('keyup', { code: 'Backquote', ctrlKey: true }))).toBe(false);
    expect(isTerminalShortcut(new KeyboardEvent('keydown', { code: 'Backquote' }))).toBe(false);
  });
});
