import { computed } from 'vue';
import type { ImpactPath } from '../view-data/review-units';
import type { PlaceStore } from './usePlace';

export function useArchitecturePaths(place: PlaceStore) {
  const architecturePathKeys = computed({ get: () => place.place.value.architecture.paths, set: (paths: Set<string>) => place.moveArchitecture({ paths }) });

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
