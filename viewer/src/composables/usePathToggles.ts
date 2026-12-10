import { computed } from 'vue';
import type { ImpactPath } from '../view-data/review-units';
import { useReviewContext } from './useReviewState';

export function usePathToggles() {
  const state = useReviewContext();
  const isArchitecture = computed(() => state.mode.value === 'architecture');
  const isEnabled = (key: string) => (isArchitecture.value ? state.architecturePathKeys.value.has(key) : !state.disabledPathKeys.value.has(key));

  function togglePathChoice(key: string): void {
    if (isArchitecture.value) {
      state.toggleArchitecturePath(key);
    } else {
      state.togglePath(key);
    }
  }

  function applyPathChoice(paths: readonly ImpactPath[], enabled: boolean): void {
    if (isArchitecture.value) {
      state.applyArchitecturePaths(paths, enabled);
    } else {
      state.applyPaths(paths, enabled);
    }
  }

  return { isEnabled, togglePathChoice, applyPathChoice };
}
