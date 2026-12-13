import { computed, ref } from 'vue';
import { selectDependencyLevel } from '../filter/dependency-level';
import { filterDependencyLevel } from '../filter/dependency-selection';
import { findDependencySpot, findFolderDependencyScope, type DependencySpot } from '../filter/dependency-spot';
import type { TreeFolder } from '../filter/file-tree';
import { buildDependencyExplorer } from '../layout/dependency-explorer';
import type { FileClass } from '../view-data/file-cards';
import type { ViewData } from '../view-data/view-data';
import { useDependencySelection } from './useDependencySelection';
import type { PlaceStore } from './usePlace';

export function useDependencyMap(report: ViewData, place: PlaceStore) {
  const dependencyMap = report.architecture?.dependencies;
  const { dependencyScope, dependencyCard, dependencyLayout } = place;
  const selection = useDependencySelection(dependencyScope);
  const rawDependencyLevel = computed(() => dependencyMap && (selectDependencyLevel(dependencyMap, dependencyScope.value) ?? selectDependencyLevel(dependencyMap, null)));
  const dependencyLevel = computed(() => rawDependencyLevel.value && filterDependencyLevel(rawDependencyLevel.value, selection.hiddenDependencyIds.value, new Set(selection.dependencyPinnedIds.value.keys())));
  const dependencyExplorer = computed(() => (rawDependencyLevel.value === undefined ? undefined : buildDependencyExplorer(rawDependencyLevel.value)));
  const locateTick = ref(0);

  function openDependencyScope(scope: string | null): void {
    dependencyScope.value = scope;
  }

  function findCardSpot(targetId: string): DependencySpot | undefined {
    return findDependencySpot(dependencyMap, targetId);
  }

  function findFolderScope(folder: TreeFolder, fileClasses: ReadonlyMap<string, readonly FileClass[]>, isRootProject: boolean): string | undefined {
    return findFolderDependencyScope(dependencyMap, folder, fileClasses, isRootProject);
  }

  function showDependencyCard(spot: Extract<DependencySpot, { card: string }>): void {
    place.moveArchitecture({ scope: spot.scope, card: spot.card, ...(spot.scope === dependencyScope.value ? {} : { layout: undefined }) });
    locateTick.value += 1;
  }

  return { dependencyScope, dependencyCard, dependencyLayout, rawDependencyLevel, dependencyLevel, dependencyExplorer, locateTick, openDependencyScope, findCardSpot, findFolderScope, showDependencyCard, ...selection };
}
