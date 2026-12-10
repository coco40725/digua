import { ref } from 'vue';
import type { TraceDirection } from '../filter/edge-trace';
import { useArchitecturePaths } from './useArchitecturePaths';
import { useCardReveals } from './useCardReveals';

export interface CardFocus {
  cardId: string;
  tick: number;
}

export function useArchitectureFocus() {
  const architectureFocus = ref<string>();
  const cardFocus = ref<CardFocus>();
  const traceStarts = ref(new Map<string, TraceDirection>());
  const reveals = useCardReveals();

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
    reveals.removeCardPins(targetId);
  }

  function removeTraceStarts(): void {
    traceStarts.value = new Map();
    reveals.removeAllCardPins();
    architectureFocus.value = undefined;
  }

  function applyTraceStarts(starts: ReadonlyMap<string, TraceDirection>): void {
    traceStarts.value = new Map(starts);
    architectureFocus.value = [...starts.keys()].at(-1);
  }
  const architecturePaths = useArchitecturePaths();

  return { architectureFocus, cardFocus, focusCanvasCard, locateCanvasCard, traceStarts, ...reveals, toggleTraceStart, applyTraceDirection, removeTraceStart, removeTraceStarts, applyTraceStarts, ...architecturePaths };
}
