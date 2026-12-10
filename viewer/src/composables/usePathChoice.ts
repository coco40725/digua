import { ref } from 'vue';
import type { ImpactPath } from '../view-data/review-units';

export function usePathChoice() {
  const disabledPathKeys = ref(new Set<string>());

  function togglePath(key: string): void {
    const next = new Set(disabledPathKeys.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    disabledPathKeys.value = next;
  }

  function removeAllPaths(paths: readonly ImpactPath[]): void {
    disabledPathKeys.value = new Set(paths.map((path) => path.key));
  }

  function applyPaths(paths: readonly ImpactPath[], enabled: boolean): void {
    const next = new Set(disabledPathKeys.value);

    paths.forEach((path) => (enabled ? next.delete(path.key) : next.add(path.key)));
    disabledPathKeys.value = next;
  }

  function selectFirstPath(paths: readonly ImpactPath[]): void {
    disabledPathKeys.value = new Set(paths.slice(1).map((path) => path.key));
  }

  return { disabledPathKeys, togglePath, selectFirstPath, removeAllPaths, applyPaths };
}
