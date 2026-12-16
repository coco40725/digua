import { onBeforeUnmount, watch } from 'vue';
import type { AgentFocusPlan } from '../filter/agent-focus-plan';
import { readAgentFocusTime, type AgentFocus } from '../view-data/agent-focus';
import { useAgentFocus } from './useAgentFocus';
import type { ReviewState } from './useReviewState';

const CONTEXT_DEBOUNCE_MS = 500;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

interface ViewContextPost {
  mode: string;
  unit: string | null;
  selected: string[];
  focus: string | null;
}

export interface AgentView extends ViewContextPost {
  selectedTotal: number;
}

const MAX_SELECTED = 20;

export function readAgentView(state: ReviewState): AgentView {
  const isReview = state.mode.value === 'review';
  const selection = state.selection.value?.id;
  const traced = [...state.traceStarts.value.keys()];
  const picked = [...new Set([...(selection === undefined ? [] : [selection]), ...traced])];

  return {
    mode: state.mode.value,
    unit: isReview ? (state.selectedUnit.value?.title ?? null) : null,
    selected: picked.slice(0, MAX_SELECTED),
    selectedTotal: picked.length,
    focus: state.agentRestriction.value?.focus.name ?? null,
  };
}

function describeView(state: ReviewState): string {
  const { mode, unit, selected, focus } = readAgentView(state);
  const view: ViewContextPost = { mode, unit, selected, focus };

  return JSON.stringify(view);
}

function receiveFocus(state: ReviewState, focus: AgentFocus, plan: AgentFocusPlan, isOpeningFocus: boolean): void {
  const isShown = isOpeningFocus || state.place.place.value.architecture.agent === readAgentFocusTime(focus);

  if (isShown) {
    state.receiveAgentFocus(focus, plan);
  } else {
    state.applyAgentFocus(focus, plan);
  }
}

function subscribeAgentFocus(state: ReviewState): void {
  const { agentFocus, agentFocusPlan, agentFocusOnline, agentFocusProblem, isOpeningFocus } = useAgentFocus(state.report, true);

  watch(agentFocusPlan, (plan) => {
    const focus = agentFocus.value;

    if (plan === undefined || focus === undefined) {
      state.removeAgentFocus();
    } else {
      receiveFocus(state, focus, plan, isOpeningFocus.value);
    }
  });
  watch(agentFocusOnline, (online) => (state.serveOnline.value = online));
  watch(agentFocusProblem, (problem) => (state.agentFocusProblem.value = problem));
}

export function useServeBridge(state: ReviewState, served: boolean): void {
  if (!served) {
    return;
  }

  state.served.value = true;
  subscribeAgentFocus(state);

  let contextTimer: number | undefined;
  const sendContext = (payload: string) => fetch('/api/context', { method: 'POST', headers: JSON_HEADERS, body: payload }).catch(() => (state.serveOnline.value = false));

  watch(() => describeView(state), (payload) => {
    window.clearTimeout(contextTimer);
    contextTimer = window.setTimeout(() => void sendContext(payload), CONTEXT_DEBOUNCE_MS);
  }, { immediate: true });
  onBeforeUnmount(() => window.clearTimeout(contextTimer));
}
