<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { findFocusGroupKey } from '../filter/focus-collapse';
import AgentFocusBar from './AgentFocusBar.vue';
import CanvasLegend from './CanvasLegend.vue';
import FocusOrigins from './FocusOrigins.vue';
import FlowCanvas from './FlowCanvas.vue';
import MechanismHead from './MechanismHead.vue';
import UiIcon from './UiIcon.vue';

defineProps<{ title: string; selectedId?: string; detailsFor: (targetId: string, cardId: string) => boolean }>();
const emit = defineEmits<{ card: [cardId: string]; row: [rowId: string, cardId: string]; details: [targetId: string, cardId: string] }>();
const state = useReviewContext();
const { t } = useI18n();
const isMechanismView = computed(() => state.isMechanismView.value);
const isFixedView = computed(() => state.isRouteView.value || isMechanismView.value);
const fitKey = computed(() => {
  if (isMechanismView.value) return `mechanism:${state.mechanismSeeds.value.join(' ')}|${state.mechanismStructure.value?.cards.length ?? 0}`;

  return state.isRouteView.value ? `routes:${state.architecturePathKeys.value.size}` : `${[...state.traceStarts.value.keys()][0] ?? ''}|${state.agentRestriction.value?.focus.created_at ?? ''}`;
});
const isAgentView = computed(() => !isFixedView.value && state.latestAgentFocus.value !== undefined);
const showOrigins = computed(() => !isFixedView.value && state.agentRestriction.value === undefined);
const isMechanismPending = computed(() => isMechanismView.value && state.mechanismPending.value);
const pendingText = computed(() => {
  if (isMechanismPending.value) return t('canvas.mechanism.pending');

  return state.focusPending.value ? t('canvas.layoutPending') : '';
});

function removeDrawnPaths(): void {
  state.architecturePathKeys.value = new Set();
}

function toggleCard(cardId: string): void {
  if (isMechanismView.value && state.openMechanismRoute(cardId)) {
    return;
  }

  state.toggleFocusExpansion(cardId);
}

function emitCard(cardId: string): void {
  const groupKey = findFocusGroupKey(cardId);

  if (groupKey !== undefined) {
    state.applyFocusGroupOpen(groupKey, true);

    return;
  }

  emit('card', cardId);
}

function emitRow(rowId: string, cardId: string): void {
  emit('row', rowId, cardId);
}

function emitDetails(targetId: string, cardId: string): void {
  emit('details', targetId, cardId);
}
</script>

<template>
  <section class="focus-pane" :aria-label="t('canvas.focus.label')">
    <header class="focus-head">
      <div class="focus-title">
        <h2 v-if="isMechanismView">{{ t('canvas.mechanism.title', { names: title }) }}</h2>
        <h2 v-else-if="state.isRouteView.value">{{ t('canvas.focus.routesTitle', { count: state.architecturePathKeys.value.size }) }}</h2>
        <h2 v-else>{{ t('canvas.focus.title', { title }) }}</h2>
        <MechanismHead v-if="isMechanismView" />
        <p v-else-if="state.isRouteView.value">{{ t('canvas.focus.routesHint') }}</p>
        <p v-else-if="state.agentRestriction.value">{{ t('canvas.agentFocus.hint') }}</p>
        <p v-else>{{ t('canvas.focus.focusHint') }}</p>
        <FocusOrigins v-if="showOrigins" />
      </div>
      <span v-if="pendingText" class="focus-pending">{{ pendingText }}</span>
      <button v-if="isMechanismView" type="button" class="focus-close" :aria-label="t('canvas.mechanism.clear')" :title="t('canvas.mechanism.clear')" @click="state.removeMechanismSeeds"><UiIcon name="close" /></button>
      <button v-else-if="state.isRouteView.value" type="button" class="focus-close" :aria-label="t('canvas.focus.clearRoutes')" :title="t('canvas.focus.clearRoutes')" @click="removeDrawnPaths"><UiIcon name="close" /></button>
      <button v-else type="button" class="focus-close" :aria-label="t('canvas.focus.close')" :title="t('canvas.focus.closeTitle')" @click="state.removeTraceStarts"><UiIcon name="close" /></button>
    </header>
    <AgentFocusBar v-if="isAgentView" />
    <FlowCanvas
      flow-id="focus"
      :canvas="state.focusCanvas.value"
      :fit-key="fitKey"
      :zoom="undefined"
      :selected-id="selectedId"
      :reveal-card-id="state.cardFocus.value?.cardId"
      :reveal-tick="state.cardFocus.value?.tick"
      :details-for="detailsFor"
      :trace-starts="[...state.traceStarts.value]"
      @card="emitCard"
      @row="emitRow"
      @details="emitDetails"
      @toggle="toggleCard"
      @card-depth="state.applyFocusGroupOpen"
    >
      <CanvasLegend view="architecture" />
    </FlowCanvas>
  </section>
</template>

<style scoped>
.focus-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--border-strong);
  background: var(--bg);
}

.focus-head {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3) var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.focus-title {
  flex: 1;
  min-width: 0;
}

.focus-title h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-md, 15px);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.focus-title p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.focus-pending {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 28px;
}

.focus-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font-size: 16px;
  cursor: pointer;
}

.focus-close:hover {
  background: var(--card-hover);
}
</style>
