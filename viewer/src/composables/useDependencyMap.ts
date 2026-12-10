import { computed, ref } from 'vue';
import { selectDependencyLevel } from '../filter/dependency-level';
import { findDependencySpot, type DependencySpot } from '../filter/dependency-spot';
import type { ViewData } from '../view-data/view-data';
import type { PlaceStore } from './usePlace';

export function useDependencyMap(report: ViewData, place: PlaceStore) {
  const dependencyMap = report.architecture?.dependencies;
  const { dependencyScope, dependencyCard, dependencyLayout } = place;
  const dependencyLevel = computed(() => dependencyMap && (selectDependencyLevel(dependencyMap, dependencyScope.value) ?? selectDependencyLevel(dependencyMap, null)));
  const locateTick = ref(0);

  function openDependencyScope(scope: string | null): void {
    dependencyScope.value = scope;
  }

  function findCardSpot(targetId: string): DependencySpot | undefined {
    return findDependencySpot(dependencyMap, targetId);
  }

  function showDependencyCard(spot: Extract<DependencySpot, { card: string }>): void {
    place.moveArchitecture({ scope: spot.scope, card: spot.card, ...(spot.scope === dependencyScope.value ? {} : { layout: undefined }) });
    locateTick.value += 1;
  }

  return { dependencyScope, dependencyCard, dependencyLayout, dependencyLevel, locateTick, openDependencyScope, findCardSpot, showDependencyCard };
}
