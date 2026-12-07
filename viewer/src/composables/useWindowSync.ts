import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import type { ReviewState } from './useReviewState';

export type WindowRole = 'main' | 'drawer';

export const DRAWER_HASH = '#drawer';

type MessageType = 'ready' | 'state' | 'closed';

interface SyncMessage {
  source: 'digua';
  type: MessageType;
  payload?: string;
}

interface SyncedState {
  selection: ReviewState['selection']['value'] | null;
  schemaOpen: boolean;
  schemaFocus: string | null;
  drawerTab: ReviewState['drawerTab']['value'];
  hovered: string | null;
}

function readSyncedState(state: ReviewState): string {
  const synced: SyncedState = {
    selection: state.selection.value ?? null,
    schemaOpen: state.schemaOpen.value,
    schemaFocus: state.schemaFocus.value ?? null,
    drawerTab: state.drawerTab.value,
    hovered: state.hoveredCardId.value ?? null,
  };

  return JSON.stringify(synced);
}

function applySyncedState(state: ReviewState, payload: string): void {
  const synced = JSON.parse(payload) as SyncedState;

  state.selection.value = synced.selection ?? undefined;
  state.schemaOpen.value = synced.schemaOpen;
  state.schemaFocus.value = synced.schemaFocus ?? undefined;
  state.drawerTab.value = synced.drawerTab;
  state.hoveredCardId.value = synced.hovered ?? undefined;
}

function isSyncMessage(value: unknown): value is SyncMessage {
  return typeof value === 'object' && value !== null && (value as SyncMessage).source === 'digua';
}

interface SyncSession {
  state: ReviewState;
  detached: Ref<boolean>;
  peer: Window | null;
  synced: boolean;
  lastPayload: string;
}

function sendMessage(session: SyncSession, type: MessageType, payload?: string): void {
  session.peer?.postMessage({ source: 'digua', type, payload } satisfies SyncMessage, '*');
}

function applyMessage(session: SyncSession, event: MessageEvent): void {
  if (!isSyncMessage(event.data) || event.source !== session.peer) {
    return;
  }

  if (event.data.type === 'closed') {
    session.detached.value = false;
    session.peer = null;
  } else if (event.data.type === 'ready') {
    session.synced = true;
    session.lastPayload = readSyncedState(session.state);
    sendMessage(session, 'state', session.lastPayload);
  } else if (event.data.payload !== undefined) {
    session.synced = true;
    session.lastPayload = event.data.payload;
    applySyncedState(session.state, event.data.payload);
  }
}

function sendChangedState(session: SyncSession, payload: string): void {
  if (session.synced && payload !== session.lastPayload) {
    session.lastPayload = payload;
    sendMessage(session, 'state', payload);
  }
}

export function useWindowSync(state: ReviewState, role: WindowRole) {
  const session: SyncSession = { state, detached: ref(false), peer: role === 'drawer' ? window.opener as Window | null : null, synced: false, lastPayload: '' };
  const applyEvent = (event: MessageEvent) => applyMessage(session, event);

  function openDrawerWindow(): void {
    const popup = window.open(`${location.href.split('#')[0]}${DRAWER_HASH}`, 'digua-drawer', 'popup=yes,width=960,height=900');

    if (popup) {
      session.peer = popup;
      session.synced = false;
      session.detached.value = true;
    }
  }

  function closeDrawerWindow(): void {
    if (role === 'drawer') {
      sendMessage(session, 'closed');
      window.close();
      return;
    }

    session.peer?.close();
    session.peer = null;
    session.detached.value = false;
  }

  watch(() => readSyncedState(state), (payload) => sendChangedState(session, payload));
  onMounted(() => {
    window.addEventListener('message', applyEvent);
    window.addEventListener('beforeunload', () => (role === 'drawer' ? sendMessage(session, 'closed') : session.peer?.close()));
    sendMessage(session, 'ready');
  });
  onBeforeUnmount(() => window.removeEventListener('message', applyEvent));

  return { role, detached: session.detached, openDrawerWindow, closeDrawerWindow };
}
