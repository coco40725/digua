<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { describeSchema } from '../view-data/canvas-captions';
import FlowCanvas from './FlowCanvas.vue';

const state = useReviewContext();
const { t } = useI18n();
const selectedId = computed(() => (state.selection.value?.kind === 'table' ? `table:${state.selection.value.id}` : undefined));
const fitKey = computed(() => state.schemaFocus.value ?? 'all');

function selectTable(cardId: string): void {
  state.select({ kind: 'table', id: cardId.slice(cardId.indexOf(':') + 1) });
}

function selectRowTable(_rowId: string, cardId: string): void {
  selectTable(cardId);
}

function openAllTables(): void {
  state.openSchema();
}

function saveCanvasZoom(zoom: number | undefined): void {
  state.layout.canvasZoom.value = zoom;
}

function markHoveredCard(cardId: string | undefined): void {
  state.hoveredCardId.value = cardId;
}
</script>

<template>
  <section class="schema-pane" :aria-label="t('details.schemaPane.label')">
    <div class="toolbar">
      <span v-if="state.schemaFocus.value" class="focus">
        <i18n-t keypath="details.schemaPane.focus" scope="global">
          <template #table><span class="focus-name">{{ state.schemaFocus.value }}</span></template>
        </i18n-t>
        <button @click="openAllTables">{{ t('details.schemaPane.showAll') }}</button>
      </span>
      <span v-else class="summary">{{ describeSchema(state.report) }}</span>
      <span class="key"><i class="write" />{{ t('details.shared.write') }} <i class="read" />{{ t('details.shared.read') }}</span>
    </div>
    <FlowCanvas
      flow-id="schema"
      :canvas="state.schemaCanvas.value"
      :fit-key="fitKey"
    :zoom="state.layout.canvasZoom.value"
    @zoom="saveCanvasZoom"
      :selected-id="selectedId"
      :hovered-id="state.hoveredCardId.value"
      @card="selectTable"
      @row="selectRowTable"
      @hover="markHoveredCard"
    >
      <p v-if="(state.schemaCanvas.value?.cards.length ?? 0) === 0" class="empty">{{ t('details.schemaPane.empty') }}</p>
    </FlowCanvas>
  </section>
</template>

<style scoped>
.schema-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.toolbar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-3);
  min-height: 36px;
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: var(--text-sm);
}

.focus button {
  margin-left: var(--space-1);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
}

.key {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
  white-space: nowrap;
}

.key i {
  width: 10px;
  height: 3px;
  margin-left: var(--space-2);
  border-radius: 2px;
}

.key .write {
  background: var(--write);
}

.key .read {
  background: var(--text);
}

.empty {
  position: absolute;
  inset: 40% var(--space-5) auto;
  color: var(--muted);
  text-align: center;
}
</style>
