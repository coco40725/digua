import { computed, nextTick, ref, shallowRef, type Ref } from 'vue';
import type { AgentFocusPlan } from '../filter/agent-focus-plan';
import type { CanvasTab } from '../filter/canvas-tabs';
import type { TraceDirection } from '../filter/edge-trace';
import type { AgentRestriction } from '../filter/focus-history';
import type { AgentFocus } from '../view-data/agent-focus';
import type { ReportMode } from './useCanvasNavigation';
import { useFocusHistory } from './useFocusHistory';

export interface AgentRestrictionSources {
  mode: Ref<ReportMode>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  expandedCards: Ref<Set<string>>;
  architecturePathKeys: Ref<Set<string>>;
  canvasTab: Ref<CanvasTab>;
  applyTraceStarts: (starts: ReadonlyMap<string, TraceDirection>) => void;
  removeTraceStarts: () => void;
  toggleCard: (key: string) => void;
}

interface ReceivedFocus {
  focus: AgentFocus;
  plan: AgentFocusPlan;
}

function toggleKey(keys: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(keys);

  if (!next.delete(key)) {
    next.add(key);
  }

  return next;
}

export function useAgentRestriction(sources: AgentRestrictionSources) {
  const agentRestriction = shallowRef<AgentRestriction>();
  const receivedFocus = shallowRef<ReceivedFocus>();

  async function applyAgentFocus(focus: AgentFocus, plan: AgentFocusPlan): Promise<void> {
    receivedFocus.value = { focus, plan };

    if (plan.starts.size === 0) {
      return;
    }

    if (sources.mode.value !== 'architecture') {
      sources.mode.value = 'architecture';
      await nextTick();
    }

    sources.architecturePathKeys.value = new Set();
    agentRestriction.value = { focus, shown: plan.shown, expanded: plan.expandedCards };
    sources.applyTraceStarts(plan.starts);
    sources.canvasTab.value = 'focus';
  }

  async function applyLatestAgentFocus(): Promise<void> {
    const received = receivedFocus.value;

    if (received !== undefined) {
      await applyAgentFocus(received.focus, received.plan);
    }
  }

  function removeAgentFocus(): void {
    receivedFocus.value = undefined;

    if (agentRestriction.value !== undefined) {
      agentRestriction.value = undefined;
      sources.removeTraceStarts();
    }
  }

  function toggleFocusExpansion(cardId: string): void {
    const restriction = agentRestriction.value;

    if (restriction === undefined) {
      sources.toggleCard(cardId);
    } else {
      agentRestriction.value = { ...restriction, expanded: toggleKey(restriction.expanded, cardId) };
    }
  }

  return {
    agentRestriction,
    agentFocusProblem: ref<string>(),
    latestAgentFocus: computed(() => receivedFocus.value?.focus),
    agentFocusMissesAll: computed(() => receivedFocus.value !== undefined && receivedFocus.value.plan.starts.size === 0),
    agentShown: computed(() => agentRestriction.value?.shown),
    focusExpandedCards: computed((): ReadonlySet<string> => agentRestriction.value?.expanded ?? sources.expandedCards.value),
    applyAgentFocus, applyLatestAgentFocus, removeAgentFocus, toggleFocusExpansion,
    showAllFocus: () => (agentRestriction.value = undefined),
    ...useFocusHistory(sources, agentRestriction),
  };
}
