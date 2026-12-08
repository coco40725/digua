import { ref, watch } from 'vue';

export type LeftTab = 'paths' | 'files' | 'canvas';

interface LayoutPrefs {
  listCollapsed: boolean;
  leftTab: LeftTab;
  pathsOpen: boolean;
  detailWidth: number;
  canvasZoom: number | undefined;
  legendOpen: boolean;
}

const STORAGE_KEY = 'digua.layout.v3';

function readPrefs(): LayoutPrefs {
  const fallback: LayoutPrefs = { listCollapsed: false, leftTab: 'paths', pathsOpen: true, detailWidth: 520, canvasZoom: undefined, legendOpen: true };

  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<LayoutPrefs>) };
  } catch {
    return fallback;
  }
}

export function useLayoutPrefs() {
  const saved = readPrefs();
  const listCollapsed = ref(saved.listCollapsed);
  const leftTab = ref<LeftTab>(saved.leftTab === 'files' || saved.leftTab === 'canvas' ? saved.leftTab : 'paths');
  const legendOpen = ref(saved.legendOpen);
  const pathsOpen = ref(saved.pathsOpen);
  const detailWidth = ref(saved.detailWidth);
  const canvasZoom = ref<number | undefined>(saved.canvasZoom);

  function toggleFullCanvas(): void {
    listCollapsed.value = !listCollapsed.value;
  }

  watch([listCollapsed, leftTab, pathsOpen, detailWidth, canvasZoom, legendOpen], () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ listCollapsed: listCollapsed.value, leftTab: leftTab.value, pathsOpen: pathsOpen.value, detailWidth: detailWidth.value, canvasZoom: canvasZoom.value, legendOpen: legendOpen.value }));
  });

  return { listCollapsed, leftTab, pathsOpen, detailWidth, canvasZoom, legendOpen, toggleFullCanvas };
}
