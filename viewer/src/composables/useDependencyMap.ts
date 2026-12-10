import { computed, ref } from 'vue';
import { selectDependencyLevel } from '../filter/dependency-level';
import type { ViewData } from '../view-data/view-data';

export type ArchitectureMap = 'dependencies' | 'system';

export function useDependencyMap(report: ViewData) {
  const dependencyMap = report.architecture?.dependencies;
  const architectureMap = ref<ArchitectureMap>(dependencyMap === undefined ? 'system' : 'dependencies');
  const dependencyScope = ref<string | null>(null);
  const dependencyLevel = computed(() => dependencyMap && (selectDependencyLevel(dependencyMap, dependencyScope.value) ?? selectDependencyLevel(dependencyMap, null)));

  function openDependencyScope(scope: string | null): void {
    dependencyScope.value = dependencyMap !== undefined && selectDependencyLevel(dependencyMap, scope) !== undefined ? scope : null;
  }

  return { hasDependencyMap: dependencyMap !== undefined, architectureMap, dependencyScope, dependencyLevel, openDependencyScope };
}
