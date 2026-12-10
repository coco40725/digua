import { computed, ref, shallowRef, watch } from 'vue';
import type { TraceDirection } from '../filter/edge-trace';
import { useArchitecturePaths } from './useArchitecturePaths';
import { useCardReveals } from './useCardReveals';
import type { PlaceStore } from './usePlace';

export interface CardFocus {
  cardId: string;
  tick: number;
}

function useTraceStarts(place: PlaceStore) {
  const reviewStarts = shallowRef(new Map<string, TraceDirection>());
  const isArchitecture = () => place.mode.value === 'architecture';

  return computed({
    get: () => (isArchitecture() ? place.place.value.architecture.starts : reviewStarts.value),
    set: (starts: Map<string, TraceDirection>) => (isArchitecture() ? place.moveArchitecture({ starts }) : (reviewStarts.value = starts)),
  });
}

export function useArchitectureFocus(place: PlaceStore) {
  const architectureFocus = ref<string>();
  const cardFocus = ref<CardFocus>();
  const traceStarts = useTraceStarts(place);
  const reveals = useCardReveals();

  watch(traceStarts, (starts) => {
    if (architectureFocus.value === undefined || !starts.has(architectureFocus.value)) {
      architectureFocus.value = [...starts.keys()].at(-1);
    }
  });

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

  const architecturePaths = useArchitecturePaths(place);

  return { architectureFocus, cardFocus, focusCanvasCard, locateCanvasCard, traceStarts, ...reveals, toggleTraceStart, applyTraceDirection, removeTraceStart, removeTraceStarts, ...architecturePaths };
}
