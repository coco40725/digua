import { onBeforeUnmount, onMounted, watch } from 'vue';
import type { Note } from '../lib/note-cards';
import type { ReviewState } from './useReviewState';

const NOTES_POLL_MS = 2000;
const CONTEXT_DEBOUNCE_MS = 500;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface ViewContextPost {
  mode: string;
  unit: string | null;
  selected: string[];
}

const MAX_SELECTED = 20;

export function readAgentView(state: ReviewState): ViewContextPost {
  const isReview = state.mode.value === 'review';
  const selection = state.selection.value?.id;
  const traced = [...state.traceStarts.value.keys()];

  return {
    mode: state.mode.value,
    unit: isReview ? (state.selectedUnit.value?.title ?? null) : null,
    selected: [...new Set([...(selection === undefined ? [] : [selection]), ...traced])].slice(0, MAX_SELECTED),
  };
}

function describeView(state: ReviewState): string {
  return JSON.stringify(readAgentView(state));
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

export function useServeBridge(state: ReviewState, served: boolean): void {
  if (!served) {
    return;
  }

  state.served.value = true;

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
