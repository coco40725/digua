<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { readAgentView } from '../composables/useServeBridge';
import { resolveCard } from '../lib/card-keys';

const ARCHITECTURE_CLASS_PREFIX = 'class:';
const PANEL_SETTLE_MS = 200;

const { t } = useI18n();
const state = useReviewContext();
const nodesById = computed(() => new Map(state.report.graph.nodes.map((node) => [node.id, node])));
const view = computed(() => readAgentView(state));
const latestNote = computed(() => state.notes.value.at(-1));

function describeSelection(targetId: string): string {
  const node = nodesById.value.get(targetId);

  if (node !== undefined) {
    return node.name;
  }

  const bareId = targetId.startsWith(ARCHITECTURE_CLASS_PREFIX) ? targetId.slice(ARCHITECTURE_CLASS_PREFIX.length) : targetId;

  const title = resolveCard(bareId, undefined).title;

  return title === bareId ? (bareId.replace(/^(cs|ts):/, '').split(/[./]/).at(-1) ?? bareId) : title;
}

const place = computed(() => view.value.unit ?? (view.value.mode === 'architecture' ? t('shell.statusBar.architecture') : t('shell.statusBar.noPage')));
const picked = computed(() => {
  const [first] = view.value.selected;
  const total = view.value.selectedTotal;

  if (first === undefined) {
    return t('shell.statusBar.noCard');
  }

  if (total > view.value.selected.length) {
    return t('shell.statusBar.pickedTruncated', { name: describeSelection(first), total, shown: view.value.selected.length });
  }

  return total > 1 ? t('shell.statusBar.pickedMany', { name: describeSelection(first), total }) : t('shell.statusBar.pickedOne', { name: describeSelection(first) });
});
const canvasCardIds = computed(() => new Set(state.canvas.value?.cards.map((card) => card.id) ?? []));

function locateView(): void {
  const [first] = view.value.selected;

  if (first === undefined) {
    return;
  }

  const cardId = state.mode.value === 'review' ? resolveCard(first, nodesById.value.get(first)).key : first;

  state.locateCanvasCard(cardId);
}

function findNoteCard(noteId: string): string | undefined {
  const placed = [...state.notePlacement.value.byCard.entries()].find(([, notes]) => notes.some((note) => note.id === noteId))?.[0];
  const onCanvas = [placed, placed && `${ARCHITECTURE_CLASS_PREFIX}${placed}`].find((cardId) => cardId !== undefined && canvasCardIds.value.has(cardId));

  return onCanvas ?? undefined;
}

function openNotes(): void {
  const cardId = latestNote.value && findNoteCard(latestNote.value.id);

  state.layout.leftTab.value = 'notes';
  state.layout.listCollapsed.value = false;

  if (cardId !== undefined) {
    state.locateCanvasCard(cardId);
  }
}

watch(() => state.layout.listCollapsed.value, () => void nextTick(() => window.setTimeout(locateView, PANEL_SETTLE_MS)));
</script>

<template>
  <footer class="status-bar">
    <template v-if="state.served.value">
      <button type="button" class="agent-view" :disabled="view.selected.length === 0" :title="view.selected.length === 0 ? t('shell.statusBar.agentIdle') : t('shell.statusBar.agentLocate')" @click="locateView">
        <span class="label">{{ t('shell.statusBar.agentSees') }}</span>
        <span class="place code">{{ place }}</span>
        <span class="picked">{{ picked }}</span>
      </button>
      <span class="link" :class="{ offline: !state.serveOnline.value }">
        <svg viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3" /></svg>
        {{ state.serveOnline.value ? t('shell.statusBar.connected') : t('shell.statusBar.offline') }}
      </span>
      <button v-if="latestNote" type="button" class="latest" :class="{ unread: state.unreadNoteCount.value > 0 }" :title="t('shell.notes.open')" @click="openNotes">
        <span class="label">{{ state.unreadNoteCount.value > 0 ? t('shell.notes.unread', { count: state.unreadNoteCount.value }, state.unreadNoteCount.value) : t('shell.notes.latest') }}</span>
        <span class="text">{{ latestNote.text }}</span>
      </button>
    </template>
    <i18n-t v-else keypath="shell.statusBar.staticReport" tag="span" class="static">
      <template #command><code>digua serve</code></template>
    </i18n-t>
  </footer>
</template>

<style scoped>
.status-bar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-4);
  height: 30px;
  padding: 0 var(--space-2);
  border-top: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-xs);
}

button {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button:hover:not(:disabled) {
  border-color: var(--border-strong);
  background: var(--subtle);
}

button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

button:disabled {
  cursor: default;
}

.label {
  flex-shrink: 0;
  color: var(--muted);
}

.place {
  flex-shrink: 0;
  color: var(--ink);
}

.picked,
.text {
  overflow: hidden;
  color: var(--ink);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.link {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  color: var(--muted);
}

.link svg {
  width: 8px;
  height: 8px;
  fill: var(--added);
}

.link.offline {
  color: var(--change);
}

.link.offline svg {
  fill: var(--change);
}

.latest {
  flex: 0 1 auto;
  max-width: 44%;
  margin-left: auto;
}

.latest.unread .label {
  color: var(--accent);
  font-weight: 600;
}

.static {
  color: var(--muted);
}

.static code {
  color: var(--ink);
}
</style>
