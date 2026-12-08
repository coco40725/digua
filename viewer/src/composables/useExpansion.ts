import { ref, type Ref } from 'vue';
import { formatRestKey } from '../lib/folder-tree';

function toggleKey(target: Ref<Set<string>>, key: string): void {
  const next = new Set(target.value);

  if (!next.delete(key)) {
    next.add(key);
  }

  target.value = next;
}

export function useExpansion() {
  const expandedCards = ref(new Set<string>());
  const expandedModules = ref(new Set<string>());
  const collapsedReviewModules = ref(new Set<string>());
  const openedTables = ref<string[]>([]);
  const lastOpenedTable = ref<string>();
  const depthOverrides = ref(new Map<string, boolean>());

  function applyCardDepth(key: string, open: boolean): void {
    depthOverrides.value = new Map([...depthOverrides.value, [key, open]]);
  }

  function toggleTable(table: string): void {
    const isOpen = openedTables.value.includes(table);

    openedTables.value = isOpen ? openedTables.value.filter((name) => name !== table) : [...openedTables.value, table];
    lastOpenedTable.value = isOpen ? undefined : table;
  }

  function toggleModule(key: string): void {
    const next = new Set(expandedModules.value);
    const restKey = key.startsWith('module:') ? formatRestKey(key) : key;
    const opening = !next.has(key);

    [key, restKey].forEach((member) => (opening ? next.add(member) : next.delete(member)));
    expandedModules.value = next;
  }

  function applyModules(moduleKeys: readonly string[]): void {
    expandedModules.value = new Set(moduleKeys);
  }

  function toggleReviewModule(key: string): void {
    const restKey = key.startsWith('module:') ? formatRestKey(key) : key;
    const next = new Set(collapsedReviewModules.value);
    const collapsing = !next.has(key);

    [key, restKey].forEach((member) => (collapsing ? next.add(member) : next.delete(member)));
    collapsedReviewModules.value = next;
  }

  return {
    applyModules, toggleModule, depthOverrides, applyCardDepth, collapsedReviewModules, toggleReviewModule,
    expandedCards, expandedModules, openedTables, lastOpenedTable, toggleTable,
    toggleCard: (key: string) => toggleKey(expandedCards, key),
  };
}
