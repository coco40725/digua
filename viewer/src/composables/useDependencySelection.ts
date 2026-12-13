import { computed, ref, watch, type Ref } from 'vue';
import type { TraceDirection } from '../filter/edge-trace';

function toggleEntry(current: ReadonlySet<string>, entry: string): Set<string> {
  const next = new Set(current);

  if (!next.delete(entry)) next.add(entry);

  return next;
}

function removeEntries(current: ReadonlySet<string>, removed: readonly string[]): Set<string> {
  const blocked = new Set(removed);

  return new Set([...current].filter((entry) => !blocked.has(entry)));
}

function createPinActions(pinnedIds: Ref<ReadonlyMap<string, TraceDirection>>) {
  function toggleDependencyUnit(unitId: string): boolean {
    const next = new Map(pinnedIds.value);
    const added = !next.delete(unitId);

    if (added) next.set(unitId, 'both');
    pinnedIds.value = next;

    return added;
  }

  function addDependencyUnit(unitId: string): void {
    if (!pinnedIds.value.has(unitId)) pinnedIds.value = new Map(pinnedIds.value).set(unitId, 'both');
  }

  function selectDependencyUnit(unitId: string | undefined): void {
    pinnedIds.value = unitId === undefined ? new Map() : new Map([[unitId, 'both']]);
  }

  function applyDependencyDirection(unitId: string, direction: TraceDirection): void {
    if (pinnedIds.value.has(unitId)) pinnedIds.value = new Map(pinnedIds.value).set(unitId, direction);
  }

  function removeDependencyUnit(unitId: string): void {
    const next = new Map(pinnedIds.value);

    next.delete(unitId);
    pinnedIds.value = next;
  }

  const removeAllDependencyUnits = () => { pinnedIds.value = new Map(); };

  return { toggleDependencyUnit, addDependencyUnit, selectDependencyUnit, applyDependencyDirection, removeDependencyUnit, removeAllDependencyUnits };
}

export function useDependencySelection(dependencyScope: Ref<string | null>) {
  const dependencyPinnedIds = ref<ReadonlyMap<string, TraceDirection>>(new Map());
  const dependencyPinnedId = computed(() => [...dependencyPinnedIds.value.keys()].at(-1));
  const hiddenDependencyIds = ref<ReadonlySet<string>>(new Set());
  const expandedDependencyGroups = ref<ReadonlySet<string>>(new Set());

  watch(dependencyScope, () => {
    dependencyPinnedIds.value = new Map();
    hiddenDependencyIds.value = new Set();
    expandedDependencyGroups.value = new Set();
  });

  const toggleHiddenDependencyId = (unitId: string) => { hiddenDependencyIds.value = toggleEntry(hiddenDependencyIds.value, unitId); };
  const hideDependencyIds = (unitIds: readonly string[]) => { hiddenDependencyIds.value = new Set([...hiddenDependencyIds.value, ...unitIds]); };
  const showDependencyIds = (unitIds: readonly string[]) => { hiddenDependencyIds.value = removeEntries(hiddenDependencyIds.value, unitIds); };
  const removeAllHiddenDependencyIds = () => { hiddenDependencyIds.value = new Set(); };
  const toggleDependencyGroup = (key: string) => { expandedDependencyGroups.value = toggleEntry(expandedDependencyGroups.value, key); };
  const expandDependencyGroups = (keys: readonly string[]) => { expandedDependencyGroups.value = new Set([...expandedDependencyGroups.value, ...keys]); };
  const collapseDependencyGroups = (keys: readonly string[]) => { expandedDependencyGroups.value = removeEntries(expandedDependencyGroups.value, keys); };

  return {
    dependencyPinnedIds, dependencyPinnedId, hiddenDependencyIds, expandedDependencyGroups,
    ...createPinActions(dependencyPinnedIds),
    toggleHiddenDependencyId, hideDependencyIds, showDependencyIds, removeAllHiddenDependencyIds,
    toggleDependencyGroup, expandDependencyGroups, collapseDependencyGroups,
  };
}
