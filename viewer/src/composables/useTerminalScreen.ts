import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue';
import { buildTerminalTheme } from '../terminal/terminal-theme';
import { isTerminalShortcut, type TerminalDock } from './useTerminalDock';

const FONT_SIZE = 13;
const LINE_HEIGHT = 1.2;
const SCROLLBACK_LINES = 5000;
const BYTE_MASK = 0xff;

interface TerminalSize {
  columns: number;
  lines: number;
}

function readCssToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

function convertBinary(keystrokes: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(keystrokes, (character) => character.charCodeAt(0) & BYTE_MASK);
}

function createScreen(): Terminal {
  const screen = new Terminal({
    theme: buildTerminalTheme(readCssToken),
    fontFamily: readCssToken('font-code'),
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    scrollback: SCROLLBACK_LINES,
  });

  screen.attachCustomKeyEventHandler((event) => !isTerminalShortcut(event));

  return screen;
}

function connectScreen(screen: Terminal, dock: TerminalDock): (() => void)[] {
  const session = dock.session;
  const typed = screen.onData((keystrokes) => session.send(keystrokes));
  const typedBytes = screen.onBinary((keystrokes) => session.sendBytes(convertBinary(keystrokes)));

  return [
    () => typed.dispose(),
    () => typedBytes.dispose(),
    session.subscribeOutput((chunk) => screen.write(chunk)),
    session.subscribeReset(() => screen.reset()),
  ];
}

/** 把 xterm 掛在 `host` 上，接上終端機的連線：輸入、輸出、清畫面，面板大小變了就重新算行列並送 `resize`。 */
export function useTerminalScreen(host: Ref<HTMLElement | undefined>, dock: TerminalDock) {
  const screen = createScreen();
  const fit = new FitAddon();
  const cleanups: (() => void)[] = [];
  let sent: TerminalSize | undefined;

  function fitScreen(): void {
    if (host.value === undefined || host.value.clientWidth === 0 || host.value.clientHeight === 0) {
      return;
    }

    fit.fit();

    if (sent?.columns !== screen.cols || sent.lines !== screen.rows) {
      sent = { columns: screen.cols, lines: screen.rows };
      dock.session.resize(screen.cols, screen.rows);
    }
  }

  onMounted(() => {
    const observer = new ResizeObserver(() => fitScreen());

    screen.loadAddon(fit);
    screen.open(host.value as HTMLElement);
    observer.observe(host.value as HTMLElement);
    cleanups.push(...connectScreen(screen, dock), () => observer.disconnect());
    fitScreen();
  });

  watch(dock.focusRequests, () => void nextTick(() => { fitScreen(); screen.focus(); }));

  onBeforeUnmount(() => {
    cleanups.forEach((cleanup) => cleanup());
    screen.dispose();
  });
}
