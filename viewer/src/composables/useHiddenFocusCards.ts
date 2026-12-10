import { ref, watch, type Ref } from 'vue';

export function useHiddenFocusCards(shown: Readonly<Ref<ReadonlySet<string> | undefined>> | undefined) {
  const hiddenFocusCards = ref(new Set<string>());

  watch(() => shown?.value, () => (hiddenFocusCards.value = new Set()));

  function toggleFocusCard(cardId: string): void {
    const next = new Set(hiddenFocusCards.value);

    if (!next.delete(cardId)) {
      next.add(cardId);
    }

    hiddenFocusCards.value = next;
  }

  function removeHiddenFocusCards(cardIds: readonly string[]): void {
    hiddenFocusCards.value = new Set([...hiddenFocusCards.value].filter((cardId) => !cardIds.includes(cardId)));
  }

  return { hiddenFocusCards, toggleFocusCard, removeHiddenFocusCards };
}
