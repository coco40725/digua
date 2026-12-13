import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { nextTick, onBeforeUnmount, onMounted, readonly, ref, watch, type Ref } from 'vue';
import { buildTerminalTheme } from '../terminal/terminal-theme';
import { isTerminalShortcut, type TerminalDock } from './useTerminalDock';

const FONT_SIZE = 13;
const LINE_HEIGHT = 1.2;
const SCROLLBACK_LINES = 5000;
const BYTE_MASK = 0xff;
const COPIED_MS = 1600;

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

async function writeClipboard(text: string): Promise<boolean> {
  if (text === '') return false;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);

      return true;
    }
  } catch {
    return writeTextareaClipboard(text);
  }

  return writeTextareaClipboard(text);
}

function writeTextareaClipboard(text: string): boolean {
  const area = document.createElement('textarea');

  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();

  const copied = document.execCommand('copy');

  area.remove();

  return copied;
}

function readVisibleText(screen: Terminal): string {
  const active = screen.buffer.active;
  const startRow = active.viewportY;
  const lines: string[] = [];

  for (let offset = 0; offset < screen.rows; offset += 1) {
    lines.push(active.getLine(startRow + offset)?.translateToString(true) ?? '');
  }

  while (lines.length > 0 && lines.at(-1) === '') {
    lines.pop();
  }

  return lines.join('\n');
}

function isCopyKey(event: KeyboardEvent, hasSelection: boolean): boolean {
  if (event.altKey || event.key.toLowerCase() !== 'c') return false;
  if (event.ctrlKey && event.shiftKey && !event.metaKey) return hasSelection;

  return (event.ctrlKey || event.metaKey) && !event.shiftKey && hasSelection;
}

function isShiftPasteKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'v';
}

function isNativePasteKey(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'v';
}

async function sendClipboardText(screen: Terminal): Promise<void> {
  try {
    const text = await navigator.clipboard?.readText();

    if (text) {
      screen.paste(text);
    }
  } catch {
    return;
  }
}

function createScreen(onCopySelection: () => void): Terminal {
  const screen = new Terminal({
    theme: buildTerminalTheme(readCssToken),
    fontFamily: readCssToken('font-code'),
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    macOptionClickForcesSelection: true,
    scrollback: SCROLLBACK_LINES,
  });

  screen.attachCustomKeyEventHandler((event) => {
    if (isTerminalShortcut(event)) return false;
    if (event.type !== 'keydown') return true;
    if (isCopyKey(event, screen.hasSelection())) {
      onCopySelection();

      return false;
    }

    if (isShiftPasteKey(event)) {
      void sendClipboardText(screen);

      return false;
    }

    return !isNativePasteKey(event);
  });

  return screen;
}

function connectScreen(screen: Terminal, dock: TerminalDock, onSelection: () => void): (() => void)[] {
  const session = dock.session;
  const typed = screen.onData((keystrokes) => session.send(keystrokes));
  const typedBytes = screen.onBinary((keystrokes) => session.sendBytes(convertBinary(keystrokes)));
  const selected = screen.onSelectionChange(onSelection);

  return [
    () => typed.dispose(),
    () => typedBytes.dispose(),
    () => selected.dispose(),
    session.subscribeOutput((chunk) => screen.write(chunk)),
    session.subscribeReset(() => screen.reset()),
  ];
}

function createClipboardState(getScreen: () => Terminal) {
  const hasSelection = ref(false);
  const copied = ref(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  function markCopied(): void {
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => { copied.value = false; }, COPIED_MS);
  }

  function writeSelectedText(): void {
    const screen = getScreen();
    const text = screen.getSelection();

    if (text === '') return;

    void writeClipboard(text).then((ok) => { if (ok) markCopied(); });
    screen.clearSelection();
    hasSelection.value = false;
  }

  function writeTerminalClipboard(): void {
    const screen = getScreen();
    const text = screen.hasSelection() ? screen.getSelection() : readVisibleText(screen);

    void writeClipboard(text).then((ok) => { if (ok) markCopied(); });
  }

  function stopCopiedTimer(): void {
    clearTimeout(copiedTimer);
  }

  return { hasSelection, copied, writeSelectedText, writeTerminalClipboard, stopCopiedTimer };
}

/** 把 xterm 掛在 `host` 上，接上終端機的連線、複製貼上與大小同步。 */
export function useTerminalScreen(host: Ref<HTMLElement | undefined>, dock: TerminalDock) {
  const clipboard = createClipboardState(() => screen);
  const screen = createScreen(clipboard.writeSelectedText);
  const fit = new FitAddon();
  const cleanups: (() => void)[] = [];
  let sent: TerminalSize | undefined;

  function fitScreen(): void {
    if (host.value === undefined || host.value.clientWidth === 0 || host.value.clientHeight === 0) return;

    fit.fit();

    if (sent?.columns !== screen.cols || sent.lines !== screen.rows) {
      sent = { columns: screen.cols, lines: screen.rows };
      dock.session.resize(screen.cols, screen.rows);
    }
  }

  onMounted(() => {
    const container = host.value as HTMLElement;
    const observer = new ResizeObserver(() => fitScreen());
    const writeContextCopy = (event: MouseEvent) => {
      if (!screen.hasSelection()) return;

      event.preventDefault();
      clipboard.writeSelectedText();
    };

    screen.loadAddon(fit);
    screen.open(container);
    observer.observe(container);
    container.addEventListener('contextmenu', writeContextCopy);
    cleanups.push(
      ...connectScreen(screen, dock, () => { clipboard.hasSelection.value = screen.hasSelection(); }),
      () => observer.disconnect(),
      () => container.removeEventListener('contextmenu', writeContextCopy),
    );
    fitScreen();
  });

  watch(dock.focusRequests, () => void nextTick(() => { fitScreen(); screen.focus(); }));
  onBeforeUnmount(() => {
    clipboard.stopCopiedTimer();
    cleanups.forEach((cleanup) => cleanup());
    screen.dispose();
  });

  return { hasSelection: readonly(clipboard.hasSelection), copied: readonly(clipboard.copied), writeTerminalClipboard: clipboard.writeTerminalClipboard };
}
