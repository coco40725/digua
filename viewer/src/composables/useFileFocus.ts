import { computed } from 'vue';
import { useReviewContext } from './useReviewState';

export function useFileFocus() {
  const state = useReviewContext();
  const isArchitecture = computed(() => state.mode.value === 'architecture');
  const canvasCardIds = computed(() => new Set(state.canvas.value?.cards.map((card) => card.id) ?? []));
  const findReviewCard = (path: string) => [...(state.fileCardKeys.get(path) ?? [])].find((key) => canvasCardIds.value.has(key));

  function isLocatable(path: string): boolean {
    return isArchitecture.value ? state.fileClasses.has(path) : findReviewCard(path) !== undefined;
  }

  function openFocusFile(path: string): void {
    const [first] = state.fileClasses.get(path) ?? [];
    const startId = first === undefined ? undefined : `class:${first.classKey}`;

    if (startId === undefined) return;

    if (!state.traceStarts.value.has(startId)) {
      state.toggleTraceStart(startId);
    } else {
      state.architectureFocus.value = startId;
    }

    state.showReviewCard(startId);
  }

  function focusArchitectureFile(path: string): void {
    if (state.isFocusTabActive.value) {
      openFocusFile(path);

      return;
    }

    const match = (state.fileClasses.get(path) ?? []).find((entry) => state.findCardSpot(`class:${entry.classKey}`) !== undefined);

    if (match !== undefined) {
      state.locateCanvasCard(`class:${match.classKey}`);

      return;
    }

    openFocusFile(path);
  }

  function openFolderLevel(scope: string): void {
    state.openDependencyScope(scope);

    if (state.layout.focusLayout.value === 'tabs') {
      state.layout.canvasTab.value = 'map';
    }
  }

  function selectFile(path: string): void {
    if (!isLocatable(path)) {
      return;
    }

    state.activeFile.value = path;

    if (isArchitecture.value) {
      focusArchitectureFile(path);
    } else {
      state.focusCanvasCard(findReviewCard(path) ?? path);
    }
  }

  return { isLocatable, selectFile, openFolderLevel };
}
