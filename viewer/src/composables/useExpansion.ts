import { ref, type Ref } from 'vue';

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
  const openedTables = ref<string[]>([]);
  const lastOpenedTable = ref<string>();

  function toggleTable(table: string): void {
    const isOpen = openedTables.value.includes(table);

    openedTables.value = isOpen ? openedTables.value.filter((name) => name !== table) : [...openedTables.value, table];
    lastOpenedTable.value = isOpen ? undefined : table;
  }

  function applyModules(moduleKeys: readonly string[]): void {
    expandedModules.value = new Set(moduleKeys);
  }

  return {
    applyModules,
    expandedCards, expandedModules, openedTables, lastOpenedTable, toggleTable,
    toggleCard: (key: string) => toggleKey(expandedCards, key),
    toggleModule: (key: string) => toggleKey(expandedModules, key),
  };
}
