import { ref, watch, type Ref } from 'vue';

function toggleEntry(current: ReadonlySet<string>, entry: string): Set<string> {
  const next = new Set(current);

  if (!next.delete(entry)) next.add(entry);

  return next;
}

function removeEntries(current: ReadonlySet<string>, removed: readonly string[]): Set<string> {
  const blocked = new Set(removed);

  return new Set([...current].filter((entry) => !blocked.has(entry)));
}

function applyEntry(current: ReadonlySet<string>, entry: string, open: boolean): Set<string> {
  const next = new Set(current);

  if (open) {
    next.add(entry);
  } else {
    next.delete(entry);
  }

  return next;
}

export function useHiddenFocusCards(shown: Readonly<Ref<ReadonlySet<string> | undefined>> | undefined) {
  const hiddenFocusCards = ref(new Set<string>());
  const expandedFocusGroups = ref<ReadonlySet<string>>(new Set());

  watch(() => shown?.value, () => {
    hiddenFocusCards.value = new Set();
    expandedFocusGroups.value = new Set();
  });

  const toggleFocusCard = (cardId: string) => { hiddenFocusCards.value = toggleEntry(hiddenFocusCards.value, cardId); };
  const addHiddenFocusCards = (cardIds: readonly string[]) => { hiddenFocusCards.value = new Set([...hiddenFocusCards.value, ...cardIds]); };
  const removeHiddenFocusCards = (cardIds: readonly string[]) => { hiddenFocusCards.value = removeEntries(hiddenFocusCards.value, cardIds); };
  const toggleFocusGroup = (groupKey: string) => { expandedFocusGroups.value = toggleEntry(expandedFocusGroups.value, groupKey); };
  const applyFocusGroupOpen = (groupKey: string, open: boolean) => { expandedFocusGroups.value = applyEntry(expandedFocusGroups.value, groupKey, open); };
  const expandFocusGroups = (keys: readonly string[]) => { expandedFocusGroups.value = new Set([...expandedFocusGroups.value, ...keys]); };
  const collapseFocusGroups = (keys: readonly string[]) => { expandedFocusGroups.value = removeEntries(expandedFocusGroups.value, keys); };
  const removeAllFocusGroups = () => { expandedFocusGroups.value = new Set(); };

  return {
    hiddenFocusCards, expandedFocusGroups,
    toggleFocusCard, addHiddenFocusCards, removeHiddenFocusCards,
    toggleFocusGroup, applyFocusGroupOpen, expandFocusGroups, collapseFocusGroups, removeAllFocusGroups,
  };
}
