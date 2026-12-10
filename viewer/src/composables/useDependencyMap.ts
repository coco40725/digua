import { computed } from 'vue';
import { selectDependencyLevel } from '../filter/dependency-level';
import type { ViewData } from '../view-data/view-data';
import type { PlaceStore } from './usePlace';

export type { ArchitectureMap } from '../place/place';

export function useDependencyMap(report: ViewData, place: PlaceStore) {
  const dependencyMap = report.architecture?.dependencies;
  const { architectureMap, dependencyScope } = place;
  const dependencyLevel = computed(() => dependencyMap && (selectDependencyLevel(dependencyMap, dependencyScope.value) ?? selectDependencyLevel(dependencyMap, null)));

  function openDependencyScope(scope: string | null): void {
    dependencyScope.value = scope;
  }

  return { hasDependencyMap: dependencyMap !== undefined, architectureMap, dependencyScope, dependencyLevel, openDependencyScope };
}
