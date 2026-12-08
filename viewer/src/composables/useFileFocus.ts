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

  function focusArchitectureFile(path: string): void {
    const [first] = state.fileClasses.get(path) ?? [];
    const startId = first === undefined ? undefined : `class:${first.classKey}`;

    if (startId !== undefined && !state.traceStarts.value.has(startId)) {
      state.toggleTraceStart(startId);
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

  return { isLocatable, selectFile };
}
