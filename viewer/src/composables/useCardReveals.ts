import { ref } from 'vue';
import { toggleRevealSide, type RevealSide } from '../lib/card-reveals';
import type { RevealDirection } from '../lib/review-depth';

export function useCardReveals() {
  const cardReveals = ref(new Map<string, RevealDirection>());

  function toggleCardReveal(targetId: string, side: RevealSide): void {
    const next = new Map(cardReveals.value);
    const direction = toggleRevealSide(next.get(targetId), side);

    if (direction === undefined) {
      next.delete(targetId);
    } else {
      next.set(targetId, direction);
    }

    cardReveals.value = next;
  }

  function removeCardReveal(targetId: string): void {
    const next = new Map(cardReveals.value);

    next.delete(targetId);
    cardReveals.value = next;
  }

  function removeCardReveals(): void {
    cardReveals.value = new Map();
  }

  return { cardReveals, toggleCardReveal, removeCardReveal, removeCardReveals };
}
