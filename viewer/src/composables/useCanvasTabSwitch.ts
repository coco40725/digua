import { computed, watch } from 'vue';
import { countFocusItems, selectCanvasTab } from '../filter/canvas-tabs';
import type { ReviewState } from './useReviewState';

export function useCanvasTabSwitch(state: ReviewState) {
  const focusCount = computed(() => countFocusItems(state.routeCount.value + state.mechanismCount.value, state.traceStarts.value.size));

  function closeOtherTabs(): void {
    if (state.schemaOpen.value) {
      state.closeSchema();
    }

    state.closeChecks();
  }

  watch(focusCount, (count, previousCount) => {
    state.layout.canvasTab.value = selectCanvasTab(state.layout.canvasTab.value, previousCount ?? 0, count);

    if (count > (previousCount ?? 0)) {
      closeOtherTabs();
    }
  });

  watch(() => state.routeCount.value + state.mechanismCount.value, (count, previousCount) => {
    if (count > (previousCount ?? 0)) {
      state.layout.canvasTab.value = 'focus';
      closeOtherTabs();
    }
  });

  return { focusCount };
}
