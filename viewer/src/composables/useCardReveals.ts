import { ref } from 'vue';

export function useCardReveals() {
  const cardPins = ref(new Map<string, string>());

  function toggleCardPin(cardId: string, ownerId: string): void {
    const next = new Map(cardPins.value);

    if (!next.delete(cardId)) {
      next.set(cardId, ownerId);
    }

    cardPins.value = next;
  }

  function addCardPins(cardIds: readonly string[], ownerId: string): void {
    cardPins.value = new Map([...cardPins.value, ...cardIds.map((cardId) => [cardId, ownerId] as const)]);
  }

  function removeCardPinIds(cardIds: readonly string[]): void {
    const removed = new Set(cardIds);

    cardPins.value = new Map([...cardPins.value].filter(([cardId]) => !removed.has(cardId)));
  }

  function removeCardPins(ownerId: string): void {
    cardPins.value = new Map([...cardPins.value].filter(([, owner]) => owner !== ownerId));
  }

  function removeAllCardPins(): void {
    cardPins.value = new Map();
  }

  return { cardPins, toggleCardPin, addCardPins, removeCardPinIds, removeCardPins, removeAllCardPins };
}
