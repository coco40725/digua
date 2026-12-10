import { ref, watch } from 'vue';
import type { CanvasTab, FocusLayout } from '../filter/canvas-tabs';

export type LeftTab = 'paths' | 'files' | 'canvas' | 'notes';

interface LayoutPrefs {
  listCollapsed: boolean;
  leftTab: LeftTab;
  detailWidth: number;
  listWidth: number;
  canvasZoom: number | undefined;
  legendOpen: boolean;
  focusLayout: FocusLayout;
  changesOnly: boolean;
}

const STORAGE_KEY = 'digua.layout.v3';

function readPrefs(): LayoutPrefs {
  const fallback: LayoutPrefs = { listCollapsed: false, leftTab: 'paths', detailWidth: 520, listWidth: 280, canvasZoom: undefined, legendOpen: false, focusLayout: 'split', changesOnly: true };

  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<LayoutPrefs>) };
  } catch {
    return fallback;
  }
}

export function useLayoutPrefs() {
  const saved = readPrefs();
  const listCollapsed = ref(saved.listCollapsed);
  const leftTab = ref<LeftTab>(saved.leftTab === 'files' || saved.leftTab === 'canvas' || saved.leftTab === 'notes' ? saved.leftTab : 'paths');
  const legendOpen = ref(saved.legendOpen);
  const detailWidth = ref(saved.detailWidth);
  const listWidth = ref(typeof saved.listWidth === 'number' ? saved.listWidth : 280);
  const canvasZoom = ref<number | undefined>(saved.canvasZoom);
  const focusLayout = ref<FocusLayout>(saved.focusLayout === 'tabs' ? 'tabs' : 'split');
  const canvasTab = ref<CanvasTab>('map');
  const changesOnly = ref(saved.changesOnly !== false);

  function toggleFullCanvas(): void {
    listCollapsed.value = !listCollapsed.value;
  }

  watch([listCollapsed, leftTab, detailWidth, listWidth, canvasZoom, legendOpen, focusLayout, changesOnly], () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ listCollapsed: listCollapsed.value, leftTab: leftTab.value, detailWidth: detailWidth.value, listWidth: listWidth.value, canvasZoom: canvasZoom.value, legendOpen: legendOpen.value, focusLayout: focusLayout.value, changesOnly: changesOnly.value }));
  });

  return { listCollapsed, leftTab, detailWidth, listWidth, canvasZoom, legendOpen, focusLayout, canvasTab, changesOnly, toggleFullCanvas };
}
