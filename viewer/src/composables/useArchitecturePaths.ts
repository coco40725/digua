import { ref } from 'vue';
import type { ImpactPath } from '../view-data/review-units';

export function useArchitecturePaths() {
  const architecturePathKeys = ref(new Set<string>());

  function toggleArchitecturePath(key: string): void {
    const next = new Set(architecturePathKeys.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    architecturePathKeys.value = next;
  }

  function applyArchitecturePaths(paths: readonly ImpactPath[], enabled: boolean): void {
    const next = new Set(architecturePathKeys.value);

    paths.forEach((path) => (enabled ? next.add(path.key) : next.delete(path.key)));
    architecturePathKeys.value = next;
  }

  return { architecturePathKeys, toggleArchitecturePath, applyArchitecturePaths };
}
