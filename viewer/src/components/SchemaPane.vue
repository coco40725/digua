<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { buildSchemaCanvas } from '../layout/schema-canvas';
import { describeSchema } from '../view-data/canvas-captions';
import BreakableText from './BreakableText.vue';
import CanvasLegend from './CanvasLegend.vue';
import FlowCanvas from './FlowCanvas.vue';
import RelationMarkers from './RelationMarkers.vue';
import SchemaTableInspector from './SchemaTableInspector.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const state = useReviewContext();
const { t } = useI18n();

const viewMode = ref<'columns' | 'graph'>('columns');

const summaries = state.schemaSummaries;
const activeTable = state.activeSchemaTable;

const activeSummary = computed(() => summaries.value.find((entry) => entry.name === activeTable.value));
const graphCanvas = computed(() => (viewMode.value === 'graph' ? buildSchemaCanvas(state.report, activeTable.value) : undefined));
const fitKey = computed(() => activeTable.value ?? 'all');
const selectedCardId = computed(() => (activeTable.value === undefined ? undefined : `table:${activeTable.value}`));
const headerSummary = computed(() => describeSchema(state.report, state.mode.value === 'review'));
const listOpen = computed(() => !state.layout.listCollapsed.value && state.layout.leftTab.value === 'canvas');
const listToggleIcon = computed((): UiIconName => (listOpen.value ? 'chevron-left' : 'chevron-right'));

function selectTable(tableName: string): void {
  state.openSchema(tableName);
}

function selectCanvasTable(cardId: string): void {
  selectTable(cardId.slice(cardId.indexOf(':') + 1));
}

function selectCanvasRow(_rowId: string, cardId: string): void {
  selectCanvasTable(cardId);
}

function showColumnsMode(): void {
  viewMode.value = 'columns';
}

function showGraphMode(): void {
  viewMode.value = 'graph';
}

function toggleList(): void {
  if (listOpen.value) {
    state.layout.listCollapsed.value = true;

    return;
  }

  state.layout.leftTab.value = 'canvas';
  state.layout.listCollapsed.value = false;
}

function markHoveredCard(cardId: string | undefined): void {
  state.hoveredCardId.value = cardId;
}
</script>

<template>
  <section class="schema-pane" :aria-label="t('details.schemaPane.label')">
    <p v-if="summaries.length === 0" class="empty">{{ t('details.schemaPane.empty') }}</p>
    <div v-else class="detail-area">
      <div class="toolbar">
        <button type="button" class="list-toggle" :aria-pressed="listOpen" :aria-label="t('details.schemaPane.toggleList')" :title="t('details.schemaPane.toggleList')" @click="toggleList">
          <UiIcon :name="listToggleIcon" :size="14" />
        </button>
        <div class="title-wrap">
          <BreakableText v-if="activeSummary" class="table-title" :text="activeSummary.name" />
          <span v-else class="summary-text">{{ headerSummary }}</span>
        </div>
        <div class="mode-switch" role="tablist" :aria-label="t('details.schemaPane.modeSwitch')">
          <button type="button" role="tab" :class="{ active: viewMode === 'columns' }" :aria-selected="viewMode === 'columns'" @click="showColumnsMode">
            {{ t('details.schemaPane.modeColumns') }}
          </button>
          <button type="button" role="tab" :class="{ active: viewMode === 'graph' }" :aria-selected="viewMode === 'graph'" @click="showGraphMode">
            {{ t('details.schemaPane.modeGraph') }}
          </button>
        </div>
      </div>
      <SchemaTableInspector v-if="viewMode === 'columns' && activeSummary" :summary="activeSummary" @select-table="selectTable" />
      <FlowCanvas
        v-else
        flow-id="schema"
        :canvas="graphCanvas"
        :fit-key="fitKey"
        :zoom="undefined"
        :fit-min-zoom="0.6"
        :selected-id="selectedCardId"
        :center-card-id="selectedCardId"
        :hovered-id="state.hoveredCardId.value"
        @card="selectCanvasTable"
        @row="selectCanvasRow"
        @hover="markHoveredCard"
      >
        <RelationMarkers />
        <CanvasLegend view="schema" />
      </FlowCanvas>
    </div>
  </section>
</template>

<style scoped>
.schema-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}

.detail-area {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.toolbar {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  min-height: 40px;
  padding: var(--space-1) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.list-toggle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card);
  color: var(--muted);
  cursor: pointer;
}

.list-toggle:hover {
  background: var(--card-hover);
  color: var(--ink);
}

.title-wrap {
  flex: 1;
  min-width: 0;
}

.table-title {
  color: var(--ink-strong);
  font-family: var(--font-code);
  font-size: var(--text-sm);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.summary-text {
  color: var(--muted);
  font-size: var(--text-sm);
}

.mode-switch {
  display: inline-flex;
  flex-shrink: 0;
  padding: 2px;
  border-radius: var(--radius-md);
  background: var(--subtle);
}

.mode-switch button {
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.mode-switch button:hover {
  color: var(--ink);
}

.mode-switch button.active {
  background: var(--card);
  color: var(--ink-strong);
  font-weight: 600;
  box-shadow: 0 1px 2px var(--shadow);
}

.empty {
  margin: var(--space-5);
  color: var(--muted);
  text-align: center;
}
</style>
