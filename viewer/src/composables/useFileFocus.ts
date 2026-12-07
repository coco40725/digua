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

  function locateArchitectureFile(path: string): void {
    const [first] = state.fileClasses.get(path) ?? [];

    if (first === undefined) {
      return;
    }

    if (first.folderKeys.some((key) => !state.expandedModules.value.has(key))) {
      state.applyModules([...state.expandedModules.value, ...first.folderKeys]);
    }

    state.focusCanvasCard(`class:${first.classKey}`);
  }

  function selectFile(path: string): void {
    if (!isLocatable(path)) {
      return;
    }

    state.activeFile.value = path;

    if (isArchitecture.value) {
      locateArchitectureFile(path);
    } else {
      state.focusCanvasCard(findReviewCard(path) ?? path);
    }
  }

  return { isLocatable, selectFile };
}
