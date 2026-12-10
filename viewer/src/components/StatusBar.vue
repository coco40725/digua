<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { readAgentView } from '../composables/useServeBridge';
import { resolveCard } from '../view-data/card-keys';
import { findCard, findNode } from '../view-data/lookups';
import DetailToggle from './DetailToggle.vue';
import FreshnessStatus from './FreshnessStatus.vue';

const ARCHITECTURE_CLASS_PREFIX = 'class:';
const PANEL_SETTLE_MS = 200;

const { t } = useI18n();
const state = useReviewContext();
const view = computed(() => readAgentView(state));
const latestNote = computed(() => state.notes.value.at(-1));
const agentFocusName = computed(() => state.latestAgentFocus.value?.name);
const isAgentFocusShown = computed(() => state.agentRestriction.value !== undefined && state.mode.value === 'architecture');

function describeSelection(targetId: string): string {
  const node = findNode(state.report, targetId);

  if (node !== undefined) {
    return node.name;
  }

  const bareId = targetId.startsWith(ARCHITECTURE_CLASS_PREFIX) ? targetId.slice(ARCHITECTURE_CLASS_PREFIX.length) : targetId;

  return findCard(state.report, bareId)?.title ?? bareId.replace(/^(cs|ts):/, '').split(/[./]/).at(-1) ?? bareId;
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

  if (state.mode.value === 'review') {
    state.locateCanvasCard(resolveCard(state.report, first).key);

    return;
  }

  [first, resolveCard(state.report, first).key, `table:${first}`].some((candidate) => state.locateCanvasCard(candidate));
}

function findNoteCard(noteId: string): string | undefined {
  const placed = [...state.notePlacement.value.byCard.entries()].find(([, notes]) => notes.some((note) => note.id === noteId))?.[0];

  if (placed === undefined || state.mode.value === 'architecture') {
    return placed;
  }

  return [placed, `${ARCHITECTURE_CLASS_PREFIX}${placed}`].find((cardId) => canvasCardIds.value.has(cardId));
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

const agentViewTitle = computed(() => (view.value.selected.length === 0 ? t('shell.statusBar.agentIdle') : t('shell.statusBar.agentLocate')));
const connectionLabel = computed(() => (state.serveOnline.value ? t('shell.statusBar.connected') : t('shell.statusBar.offline')));
const noteLabel = computed(() => {
  const unread = state.unreadNoteCount.value;

  return unread > 0 ? t('shell.notes.unread', { count: unread }, unread) : t('shell.notes.latest');
});
</script>

<template>
  <footer class="status-bar">
    <template v-if="state.served.value">
      <button type="button" class="agent-view" :disabled="view.selected.length === 0" :title="agentViewTitle" @click="locateView">
        <span class="label">{{ t('shell.statusBar.agentSees') }}</span>
        <span class="place code">{{ place }}</span>
        <span class="picked">{{ picked }}</span>
      </button>
      <span class="link" :class="{ offline: !state.serveOnline.value }">
        <svg viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3" /></svg>
        {{ connectionLabel }}
      </span>
      <FreshnessStatus />
      <DetailToggle v-if="state.agentFocusProblem.value" class="agent-focus problem" up :text="t('shell.statusBar.agentFocusUnreadable')" :detail="t('shell.statusBar.agentFocusUnreadableTitle', { detail: state.agentFocusProblem.value })" />
      <DetailToggle v-else-if="state.agentFocusMissesAll.value" class="agent-focus problem" up :text="t('shell.statusBar.agentFocusMissesAll', { name: agentFocusName })" :detail="t('shell.statusBar.agentFocusMissesAllTitle')" />
      <span v-else-if="isAgentFocusShown" class="agent-focus">{{ t('shell.statusBar.agentFocus', { name: agentFocusName }) }}</span>
      <button v-else-if="agentFocusName" type="button" class="agent-focus" :title="t('shell.statusBar.agentFocusReturnTitle')" @click="state.applyLatestAgentFocus">
        <span class="text">{{ t('shell.statusBar.agentFocusReturn', { name: agentFocusName }) }}</span>
      </button>
      <button v-if="latestNote" type="button" class="latest" :class="{ unread: state.unreadNoteCount.value > 0 }" :title="t('shell.notes.open')" @click="openNotes">
        <span class="label">{{ noteLabel }}</span>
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
  flex-wrap: wrap;
  gap: 2px var(--space-4);
  box-sizing: border-box;
  min-height: 30px;
  padding: 2px var(--space-2);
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
  min-height: 24px;
  padding: 0 var(--space-2);
  text-align: left;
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
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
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

.agent-focus {
  flex: 0 1 auto;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}

span.agent-focus {
  padding: 0 var(--space-2);
}

.agent-focus.problem {
  color: var(--change);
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
