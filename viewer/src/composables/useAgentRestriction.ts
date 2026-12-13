import { computed, ref, shallowRef, type Ref } from 'vue';
import type { AgentFocusPlan, AgentRestriction } from '../filter/agent-focus-plan';
import type { CanvasTab } from '../filter/canvas-tabs';
import { readAgentFocusTime, type AgentFocus } from '../view-data/agent-focus';
import type { PlaceStore } from './usePlace';

export interface AgentRestrictionSources {
  place: PlaceStore;
  expandedCards: Ref<Set<string>>;
  canvasTab: Ref<CanvasTab>;
  toggleCard: (key: string) => void;
  onApplied?: (primaryCardId: string | undefined) => void;
}

interface ReceivedFocus {
  focus: AgentFocus;
  plan: AgentFocusPlan;
  expanded: ReadonlySet<string>;
}

const KEPT_FOCUSES = 20;

function toggleKey(keys: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(keys);

  if (!next.delete(key)) {
    next.add(key);
  }

  return next;
}

function useReceivedFocuses(place: PlaceStore) {
  const focuses = shallowRef(new Map<number, ReceivedFocus>());
  const shownFocus = computed(() => {
    const agentId = place.place.value.architecture.agent;

    return agentId === undefined ? undefined : focuses.value.get(agentId);
  });

  function rememberFocus(received: ReceivedFocus): void {
    const next = new Map(focuses.value);

    const time = readAgentFocusTime(received.focus);

    next.delete(time);
    next.set(time, received);
    focuses.value = new Map([...next].slice(-KEPT_FOCUSES));
  }

  return { shownFocus, rememberFocus };
}

function movePlaceToAgentFocus(place: PlaceStore, focus: AgentFocus, plan: AgentFocusPlan): void {
  place.movePlace((current) => ({
    ...current,
    mode: 'architecture',
    schema: undefined,
    architecture: { ...current.architecture, paths: new Set(), starts: new Map(plan.starts), agent: readAgentFocusTime(focus) },
  }));
}

export function useAgentRestriction(sources: AgentRestrictionSources) {
  const { place } = sources;
  const latest = shallowRef<ReceivedFocus>();
  const { shownFocus, rememberFocus } = useReceivedFocuses(place);
  const agentRestriction = computed((): AgentRestriction | undefined => shownFocus.value && { focus: shownFocus.value.focus, shown: shownFocus.value.plan.shown, expanded: shownFocus.value.expanded });

  function receiveAgentFocus(focus: AgentFocus, plan: AgentFocusPlan): void {
    latest.value = { focus, plan, expanded: plan.expandedCards };
    rememberFocus(latest.value);
  }

  function applyAgentFocus(focus: AgentFocus, plan: AgentFocusPlan): void {
    receiveAgentFocus(focus, plan);

    if (plan.starts.size === 0) {
      return;
    }

    movePlaceToAgentFocus(place, focus, plan);
    sources.canvasTab.value = 'focus';
    sources.onApplied?.(plan.primaryCardId);
  }

  function applyLatestAgentFocus(): void {
    if (latest.value !== undefined) {
      applyAgentFocus(latest.value.focus, latest.value.plan);
    }
  }

  function removeAgentFocus(): void {
    latest.value = undefined;

    if (agentRestriction.value !== undefined) {
      place.moveArchitecture({ starts: new Map() });
    }
  }

  function toggleFocusExpansion(cardId: string): void {
    const shown = shownFocus.value;

    if (shown === undefined) {
      sources.toggleCard(cardId);
    } else {
      rememberFocus({ ...shown, expanded: toggleKey(shown.expanded, cardId) });
    }
  }

  return {
    agentRestriction,
    agentFocusProblem: ref<string>(),
    latestAgentFocus: computed(() => latest.value?.focus),
    agentFocusMissesAll: computed(() => latest.value !== undefined && latest.value.plan.starts.size === 0),
    agentShown: computed(() => agentRestriction.value?.shown),
    focusExpandedCards: computed((): ReadonlySet<string> => agentRestriction.value?.expanded ?? sources.expandedCards.value),
    receiveAgentFocus, applyAgentFocus, applyLatestAgentFocus, removeAgentFocus, toggleFocusExpansion,
    showAllFocus: () => place.moveArchitecture({ agent: undefined }),
  };
}
