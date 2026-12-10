import { computed, shallowRef, watch, type Ref, type ShallowRef } from 'vue';
import type { TraceDirection } from '../filter/edge-trace';
import { EMPTY_FOCUS_HISTORY, recordFocusSnapshot, advanceFocusHistory, type AgentRestriction } from '../filter/focus-history';
import type { ReportMode } from './useCanvasNavigation';

export interface FocusHistorySources {
  mode: Ref<ReportMode>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  applyTraceStarts: (starts: ReadonlyMap<string, TraceDirection>) => void;
}

export function useFocusHistory(sources: FocusHistorySources, agentRestriction: ShallowRef<AgentRestriction | undefined>) {
  const history = shallowRef(EMPTY_FOCUS_HISTORY);
  const isArchitecture = () => sources.mode.value === 'architecture';

  watch([sources.traceStarts, agentRestriction], ([starts, restriction]) => {
    if (isArchitecture()) {
      history.value = recordFocusSnapshot(history.value, { starts, restriction: starts.size === 0 ? undefined : restriction });
    }
  });
  watch(sources.traceStarts, (starts) => {
    if (starts.size === 0 && isArchitecture()) {
      agentRestriction.value = undefined;
    }
  });

  function moveFocusHistory(step: -1 | 1): void {
    const next = advanceFocusHistory(history.value, step);
    const snapshot = next.entries[next.index];

    if (next === history.value || snapshot === undefined) {
      return;
    }

    history.value = next;
    agentRestriction.value = snapshot.restriction;
    sources.applyTraceStarts(snapshot.starts);
  }

  return {
    canStepBack: computed(() => history.value.index > 0),
    canStepForward: computed(() => history.value.index < history.value.entries.length - 1),
    moveFocusHistory,
  };
}
