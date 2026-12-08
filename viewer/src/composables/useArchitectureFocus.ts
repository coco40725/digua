import { ref } from 'vue';
import type { TraceDirection } from '../lib/edge-trace';
import type { ImpactPath } from '../lib/review-units';

export interface CardFocus {
  cardId: string;
  tick: number;
}

export function useArchitectureFocus() {
  const architectureFocus = ref<string>();
  const cardFocus = ref<CardFocus>();
  const traceStarts = ref(new Set<string>());
  const traceDirection = ref<TraceDirection>('both');

  function focusCanvasCard(cardId: string): void {
    architectureFocus.value = cardId;
    traceStarts.value = new Set([cardId]);
    cardFocus.value = { cardId, tick: (cardFocus.value?.tick ?? 0) + 1 };
  }

  function toggleTraceStart(targetId: string): void {
    const next = new Set(traceStarts.value);

    if (!next.delete(targetId)) {
      next.add(targetId);
    }

    traceStarts.value = next;
    architectureFocus.value = next.has(targetId) ? targetId : undefined;
  }

  function removeTraceStarts(): void {
    traceStarts.value = new Set();
    architectureFocus.value = undefined;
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

  return { architectureFocus, cardFocus, focusCanvasCard, traceStarts, traceDirection, toggleTraceStart, removeTraceStarts, architecturePathKeys, toggleArchitecturePath, applyArchitecturePaths };
}
