import { ref, watch } from 'vue';
import type { CanvasTab, FocusLayout } from '../filter/canvas-tabs';

export type LeftTab = 'paths' | 'files' | 'canvas';
type CanvasPanelView = 'level' | 'focus';

export type TerminalDockSide = 'right' | 'bottom';

interface LayoutPrefs {
  listCollapsed: boolean;
  leftTab: LeftTab;
  detailWidth: number;
  listWidth: number;
  canvasZoom: number | undefined;
  legendOpen: boolean;
  focusLayout: FocusLayout;
  changesOnly: boolean;
  terminalDock: TerminalDockSide;
  terminalCollapsed: boolean;
  terminalWidth: number;
  terminalHeight: number;
  terminalCommand: string;
}

const STORAGE_KEY = 'digua.layout.v3';

const FALLBACK: LayoutPrefs = {
  listCollapsed: false, leftTab: 'paths', detailWidth: 520, listWidth: 280, canvasZoom: undefined, legendOpen: false, focusLayout: 'split', changesOnly: true,
  terminalDock: 'right', terminalCollapsed: false, terminalWidth: 560, terminalHeight: 320, terminalCommand: '',
};

function readPrefs(): LayoutPrefs {
  try {
    return { ...FALLBACK, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<LayoutPrefs>) };
  } catch {
    return FALLBACK;
  }
}

const readSize = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

function normalizeSavedCommand(value: unknown): string {
  if (typeof value !== 'string') return '';

  return value.trim() === 'agy' ? 'agy --effort low' : value;
}

function createTerminalPrefs(saved: LayoutPrefs) {
  return {
    terminalDock: ref<TerminalDockSide>(saved.terminalDock === 'bottom' ? 'bottom' : 'right'),
    terminalCollapsed: ref(saved.terminalCollapsed === true),
    terminalWidth: ref(readSize(saved.terminalWidth, FALLBACK.terminalWidth)),
    terminalHeight: ref(readSize(saved.terminalHeight, FALLBACK.terminalHeight)),
    terminalCommand: ref(normalizeSavedCommand(saved.terminalCommand)),
  };
}

function createCanvasPrefs(saved: LayoutPrefs) {
  return {
    canvasZoom: ref<number | undefined>(saved.canvasZoom),
    legendOpen: ref(saved.legendOpen),
    focusLayout: ref<FocusLayout>(saved.focusLayout === 'tabs' ? 'tabs' : 'split'),
    changesOnly: ref(saved.changesOnly !== false),
  };
}

export function useLayoutPrefs() {
  const saved = readPrefs();
  const listCollapsed = ref(saved.listCollapsed);
  const leftTab = ref<LeftTab>(saved.leftTab === 'files' || saved.leftTab === 'canvas' ? saved.leftTab : 'paths');
  const detailWidth = ref(saved.detailWidth);
  const listWidth = ref(readSize(saved.listWidth, FALLBACK.listWidth));
  const canvasTab = ref<CanvasTab>('map');
  const canvasPanelView = ref<CanvasPanelView>('level');
  const persisted = { listCollapsed, leftTab, detailWidth, listWidth, ...createCanvasPrefs(saved), ...createTerminalPrefs(saved) };

  function toggleFullCanvas(): void {
    listCollapsed.value = !listCollapsed.value;
  }

  watch(Object.values(persisted), () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(Object.entries(persisted).map(([key, value]) => [key, value.value]))));
  });

  return { ...persisted, canvasTab, canvasPanelView, toggleFullCanvas };
}
