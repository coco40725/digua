import { onBeforeUnmount, onMounted, watch } from 'vue';
import type { AgentFocusPlan } from '../filter/agent-focus-plan';
import type { Note } from '../filter/note-cards';
import { readAgentFocusTime, type AgentFocus } from '../view-data/agent-focus';
import { useAgentFocus } from './useAgentFocus';
import type { ReviewState } from './useReviewState';

const NOTES_POLL_MS = 2000;
const CONTEXT_DEBOUNCE_MS = 500;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface ViewContextPost {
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

async function loadNotes(state: ReviewState, lastText: { value: string }): Promise<void> {
  const response = await fetch('/api/notes', { cache: 'no-store' });
  const text = response.ok ? await response.text() : lastText.value;

  if (text !== lastText.value) {
    lastText.value = text;
    state.notes.value = JSON.parse(text) as Note[];
  }

  state.serveOnline.value = response.ok;
}

const SHOWN_FOCUS_KEY = 'digua.agentFocus.shown';

function readShownFocus(): string | null {
  try {
    return sessionStorage.getItem(SHOWN_FOCUS_KEY);
  } catch {
    return null;
  }
}

function rememberShownFocus(createdAt: string): void {
  try {
    sessionStorage.setItem(SHOWN_FOCUS_KEY, createdAt);
  } catch {
    return;
  }
}

function receiveFocus(state: ReviewState, focus: AgentFocus, plan: AgentFocusPlan): void {
  const isShown = readShownFocus() === focus.created_at || state.place.place.value.architecture.agent === readAgentFocusTime(focus);

  rememberShownFocus(focus.created_at);

  if (isShown) {
    state.receiveAgentFocus(focus, plan);
  } else {
    state.applyAgentFocus(focus, plan);
  }
}

function subscribeAgentFocus(state: ReviewState): void {
  const { agentFocus, agentFocusPlan, agentFocusProblem } = useAgentFocus(state.report, true);

  watch(agentFocusPlan, (plan) => {
    const focus = agentFocus.value;

    if (plan === undefined || focus === undefined) {
      state.removeAgentFocus();
    } else {
      receiveFocus(state, focus, plan);
    }
  });
  watch(agentFocusProblem, (problem) => (state.agentFocusProblem.value = problem));
}

export function useServeBridge(state: ReviewState, served: boolean): void {
  if (!served) {
    return;
  }

  state.served.value = true;
  subscribeAgentFocus(state);

  const lastNotes = { value: '' };
  let pollTimer: number | undefined;
  let contextTimer: number | undefined;
  const loadNotesQuietly = () => loadNotes(state, lastNotes).catch(() => (state.serveOnline.value = false));
  const sendContext = (payload: string) => fetch('/api/context', { method: 'POST', headers: JSON_HEADERS, body: payload }).catch(() => (state.serveOnline.value = false));

  watch(() => describeView(state), (payload) => {
    window.clearTimeout(contextTimer);
    contextTimer = window.setTimeout(() => void sendContext(payload), CONTEXT_DEBOUNCE_MS);
  }, { immediate: true });
  onMounted(() => {
    void loadNotesQuietly();
    pollTimer = window.setInterval(() => void loadNotesQuietly(), NOTES_POLL_MS);
  });
  onBeforeUnmount(() => {
    window.clearInterval(pollTimer);
    window.clearTimeout(contextTimer);
  });
}
