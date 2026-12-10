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

  return {
    depthOverrides, applyCardDepth,
    expandedCards, openedTables, lastOpenedTable, toggleTable,
    toggleCard: (key: string) => toggleKey(expandedCards, key),
  };
}
