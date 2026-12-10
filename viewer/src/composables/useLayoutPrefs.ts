import { ref, watch } from 'vue';
import type { CanvasTab, FocusLayout } from '../filter/canvas-tabs';

export type LeftTab = 'paths' | 'files' | 'canvas' | 'notes';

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
}

const STORAGE_KEY = 'digua.layout.v3';

const FALLBACK: LayoutPrefs = {
  listCollapsed: false, leftTab: 'paths', detailWidth: 520, listWidth: 280, canvasZoom: undefined, legendOpen: false, focusLayout: 'split', changesOnly: true,
  terminalDock: 'right', terminalCollapsed: false, terminalWidth: 560, terminalHeight: 320,
};

function readPrefs(): LayoutPrefs {
  try {
    return { ...FALLBACK, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<LayoutPrefs>) };
  } catch {
    return FALLBACK;
  }
}

const readSize = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

function createTerminalPrefs(saved: LayoutPrefs) {
  return {
    terminalDock: ref<TerminalDockSide>(saved.terminalDock === 'bottom' ? 'bottom' : 'right'),
    terminalCollapsed: ref(saved.terminalCollapsed === true),
    terminalWidth: ref(readSize(saved.terminalWidth, FALLBACK.terminalWidth)),
    terminalHeight: ref(readSize(saved.terminalHeight, FALLBACK.terminalHeight)),
  };
}

export function useLayoutPrefs() {
  const saved = readPrefs();
  const listCollapsed = ref(saved.listCollapsed);
  const leftTab = ref<LeftTab>(saved.leftTab === 'files' || saved.leftTab === 'canvas' || saved.leftTab === 'notes' ? saved.leftTab : 'paths');
  const legendOpen = ref(saved.legendOpen);
  const detailWidth = ref(saved.detailWidth);
  const listWidth = ref(readSize(saved.listWidth, FALLBACK.listWidth));
  const canvasZoom = ref<number | undefined>(saved.canvasZoom);
  const focusLayout = ref<FocusLayout>(saved.focusLayout === 'tabs' ? 'tabs' : 'split');
  const canvasTab = ref<CanvasTab>('map');
  const changesOnly = ref(saved.changesOnly !== false);
  const terminal = createTerminalPrefs(saved);
  const persisted = { listCollapsed, leftTab, detailWidth, listWidth, canvasZoom, legendOpen, focusLayout, changesOnly, ...terminal };

  function toggleFullCanvas(): void {
    listCollapsed.value = !listCollapsed.value;
  }

  watch(Object.values(persisted), () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(Object.entries(persisted).map(([key, value]) => [key, value.value]))));
  });

  return { ...persisted, canvasTab, toggleFullCanvas };
}
