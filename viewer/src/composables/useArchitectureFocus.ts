import { ref } from 'vue';
import type { ImpactPath } from '../lib/review-units';

export interface CardFocus {
  cardId: string;
  tick: number;
}

export function useArchitectureFocus() {
  const architectureFocus = ref<string>();
  const cardFocus = ref<CardFocus>();

  function focusCanvasCard(cardId: string): void {
    architectureFocus.value = cardId;
    cardFocus.value = { cardId, tick: (cardFocus.value?.tick ?? 0) + 1 };
  }
  const architecturePathKeys = ref(new Set<string>());

  function toggleArchitecturePath(key: string): void {
    const next = new Set(architecturePathKeys.value);

    if (!next.delete(key)) {
      next.add(key);
    }

    architecturePathKeys.value = next;
  }

  function applyArchitecturePaths(paths: readonly ImpactPath[], enabled: boolean): void {
    const next = new Set(architecturePathKeys.value);

    paths.forEach((path) => (enabled ? next.add(path.key) : next.delete(path.key)));
    architecturePathKeys.value = next;
  }

  return { architectureFocus, cardFocus, focusCanvasCard, architecturePathKeys, toggleArchitecturePath, applyArchitecturePaths };
}
