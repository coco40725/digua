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
  const traceStarts = ref(new Map<string, TraceDirection>());

  function locateCanvasCard(cardId: string): void {
    cardFocus.value = { cardId, tick: (cardFocus.value?.tick ?? 0) + 1 };
  }

  function focusCanvasCard(cardId: string): void {
    architectureFocus.value = cardId;
    traceStarts.value = new Map([[cardId, 'both']]);
    locateCanvasCard(cardId);
  }

  function toggleTraceStart(targetId: string): void {
    const next = new Map(traceStarts.value);

    if (!next.delete(targetId)) {
      next.set(targetId, 'both');
    }

    traceStarts.value = next;
    architectureFocus.value = next.has(targetId) ? targetId : undefined;
  }

  function applyTraceDirection(targetId: string, direction: TraceDirection): void {
    traceStarts.value = new Map(traceStarts.value).set(targetId, direction);
  }

  function removeTraceStart(targetId: string): void {
    const next = new Map(traceStarts.value);

    next.delete(targetId);
    traceStarts.value = next;
  }

  function removeTraceStarts(): void {
    traceStarts.value = new Map();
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

  return { architectureFocus, cardFocus, focusCanvasCard, locateCanvasCard, traceStarts, toggleTraceStart, applyTraceDirection, removeTraceStart, removeTraceStarts, architecturePathKeys, toggleArchitecturePath, applyArchitecturePaths };
}
