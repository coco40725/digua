<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { buildSchemaCanvas } from '../layout/schema-canvas';
import { describeSchema } from '../view-data/canvas-captions';
import BreakableText from './BreakableText.vue';
import FlowCanvas from './FlowCanvas.vue';
import SchemaTableInspector from './SchemaTableInspector.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const state = useReviewContext();
const { t } = useI18n();

const viewMode = ref<'columns' | 'graph'>('columns');
const showOverview = ref(false);

const summaries = state.schemaSummaries;
const activeTable = state.activeSchemaTable;

watch(() => state.schemaFocus.value, (focused) => {
  if (focused !== undefined) {
    showOverview.value = false;
  }
});

const activeSummary = computed(() => summaries.value.find((entry) => entry.name === activeTable.value));
const graphCanvas = computed(() => (viewMode.value === 'graph' ? buildSchemaCanvas(state.report, showOverview.value ? undefined : activeTable.value) : undefined));
const fitKey = computed(() => (showOverview.value ? 'all' : activeTable.value ?? 'all'));
const selectedCardId = computed(() => (activeTable.value === undefined ? undefined : `table:${activeTable.value}`));
const headerSummary = computed(() => describeSchema(state.report, state.mode.value === 'review'));
const listOpen = computed(() => !state.layout.listCollapsed.value && state.layout.leftTab.value === 'canvas');
const listToggleIcon = computed((): UiIconName => (listOpen.value ? 'chevron-left' : 'chevron-right'));
const overviewLabel = computed(() => (showOverview.value && activeTable.value ? t('details.schemaPane.backToFocus', { table: activeTable.value }) : t('details.schemaPane.showAll')));

function selectTable(tableName: string): void {
  showOverview.value = false;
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

function toggleOverview(): void {
  showOverview.value = !showOverview.value;
}

function toggleList(): void {
  if (listOpen.value) {
    state.layout.listCollapsed.value = true;

    return;
  }

  state.layout.leftTab.value = 'canvas';
  state.layout.listCollapsed.value = false;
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
    <p v-if="summaries.length === 0" class="empty">{{ t('details.schemaPane.empty') }}</p>
    <div v-else class="detail-area">
      <div class="toolbar">
        <button type="button" class="list-toggle" :aria-pressed="listOpen" :aria-label="t('details.schemaPane.toggleList')" :title="t('details.schemaPane.toggleList')" @click="toggleList">
          <UiIcon :name="listToggleIcon" :size="14" />
        </button>
        <div class="title-wrap">
          <BreakableText v-if="activeSummary && !showOverview" class="table-title" :text="activeSummary.name" />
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
        <button v-if="viewMode === 'graph' && activeTable" type="button" class="overview-toggle" @click="toggleOverview">
          {{ overviewLabel }}
        </button>
      </div>
      <SchemaTableInspector v-if="viewMode === 'columns' && activeSummary" :summary="activeSummary" @select-table="selectTable" />
      <FlowCanvas
        v-else
        flow-id="schema"
        :canvas="graphCanvas"
        :fit-key="fitKey"
        :zoom="state.layout.canvasZoom.value"
        :selected-id="selectedCardId"
        :hovered-id="state.hoveredCardId.value"
        @zoom="saveCanvasZoom"
        @card="selectCanvasTable"
        @row="selectCanvasRow"
        @hover="markHoveredCard"
      />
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

.overview-toggle {
  flex-shrink: 0;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.overview-toggle:hover {
  background: var(--card-hover);
}

.empty {
  margin: var(--space-5);
  color: var(--muted);
  text-align: center;
}
</style>
