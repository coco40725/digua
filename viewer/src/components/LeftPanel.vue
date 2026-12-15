<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LeftTab } from '../composables/useLayoutPrefs';
import { useReviewContext } from '../composables/useReviewState';
import CanvasPanel from './CanvasPanel.vue';
import ChecksSidebar from './ChecksSidebar.vue';
import DependencyExplorerSidebar from './DependencyExplorerSidebar.vue';
import EntryCatalog from './EntryCatalog.vue';
import FileTree from './FileTree.vue';
import SchemaTableList from './SchemaTableList.vue';
import UnitList from './UnitList.vue';

const { t } = useI18n();
const TITLES: Record<LeftTab, string> = { paths: t('shell.tabs.paths'), files: t('shell.tabs.files'), canvas: t('shell.tabs.canvas') };

const state = useReviewContext();
const isArchitecture = computed(() => state.mode.value === 'architecture');
const activeTab = computed(() => state.layout.leftTab.value);
const UNIT_TITLE_KEYS = { page: 'shell.leftPanel.affectedPages', api: 'shell.leftPanel.affectedApis' } as const;
const showChecks = computed(() => isArchitecture.value && state.checksOpen.value && activeTab.value === 'canvas');
const unitCount = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest).length);
const isUnitList = computed(() => activeTab.value === 'paths' && !isArchitecture.value);
const showSchemaList = computed(() => activeTab.value === 'canvas' && state.activeCanvasView.value === 'schema');
const showLevelList = computed(() => activeTab.value === 'canvas' && state.activeCanvasView.value === 'level' && state.dependencyExplorer.value !== undefined);
const showSplitSwitch = computed(() => activeTab.value === 'canvas' && !showSchemaList.value && state.isSplitFocus.value && state.dependencyExplorer.value !== undefined);
const selectedIds = computed((): ReadonlySet<string> => new Set(state.traceStarts.value.keys()));
const levelFocusId = computed(() => {
  const explorer = state.dependencyExplorer.value;
  const located = state.dependencyCard.value;
  const pinned = state.dependencyPinnedId.value;

  if (explorer === undefined) return undefined;
  if (located !== undefined && explorer.unitsById.has(located)) return located;
  if (pinned !== undefined && explorer.unitsById.has(pinned)) return pinned;

  return undefined;
});
const title = computed(() => {
  if (showChecks.value) return t('guards.tab');

  if (isUnitList.value) return t(UNIT_TITLE_KEYS[state.unitKind.value], { count: unitCount.value });

  if (showSchemaList.value) return t('shell.tabs.schema');

  if (activeTab.value === 'canvas' && isArchitecture.value) {
    return state.activeCanvasView.value === 'level' ? t('shell.tabs.level') : t('shell.tabs.picked');
  }

  return TITLES[activeTab.value];
});
const titleHint = computed(() => (isUnitList.value ? t('shell.leftPanel.sortHint') : undefined));

function collapseList(): void {
  state.layout.listCollapsed.value = true;
}

function selectLevelUnit(unitId: string): void {
  const added = state.toggleDependencyUnit(unitId);

  if (added) {
    state.showDependencyCard({ scope: state.dependencyScope.value, card: unitId });
  } else {
    state.dependencyCard.value = state.dependencyPinnedId.value;
  }
}

function showLevelPanel(): void {
  state.layout.canvasPanelView.value = 'level';
}

function showFocusPanel(): void {
  state.layout.canvasPanelView.value = 'focus';
}

function selectSchemaTable(tableName: string): void {
  state.openSchema(tableName);
}
</script>

<template>
  <aside v-if="!state.layout.listCollapsed.value" class="left-panel" :aria-label="title">
    <header>
      <h2 :title="titleHint">{{ title }}</h2>
      <button type="button" class="collapse" :title="t('shell.leftPanel.collapse')" :aria-label="t('shell.leftPanel.collapse')" @click="collapseList">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5" /></svg>
      </button>
    </header>
    <div v-if="showSplitSwitch && !showChecks" class="view-switch" role="group" :aria-label="t('shell.leftPanel.canvasSwitch')">
      <button type="button" :class="{ active: showLevelList }" :aria-pressed="showLevelList" @click="showLevelPanel">{{ t('shell.tabs.level') }}</button>
      <button type="button" :class="{ active: !showLevelList }" :aria-pressed="!showLevelList" @click="showFocusPanel">{{ t('shell.tabs.picked') }} <span v-if="state.traceStarts.value.size > 0" class="count">{{ state.traceStarts.value.size }}</span></button>
    </div>
    <ChecksSidebar v-if="showChecks" />
    <FileTree v-else-if="activeTab === 'files'" />
    <SchemaTableList v-else-if="showSchemaList" :summaries="state.schemaSummaries.value" :active-table="state.activeSchemaTable.value" @select="selectSchemaTable" />
    <DependencyExplorerSidebar
      v-else-if="showLevelList && state.dependencyExplorer.value"
      :explorer="state.dependencyExplorer.value"
      :focus-id="levelFocusId"
      :selected-ids="selectedIds"
      @pick="selectLevelUnit"
    />
    <CanvasPanel v-else-if="activeTab === 'canvas'" />
    <EntryCatalog v-else-if="isArchitecture" />
    <UnitList v-else />
  </aside>
</template>

<style scoped>
.left-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 280px;
  min-height: 0;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 var(--space-2) 0 var(--space-4);
  border-bottom: 1px solid var(--border);
}

h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}

.view-switch {
  display: grid;
  flex-shrink: 0;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.view-switch button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: var(--subtle);
  color: var(--muted);
  font: inherit;
  font-size: var(--text-xs);
  font-weight: 500;
  cursor: pointer;
}

.view-switch button:hover {
  color: var(--ink);
}

.view-switch button.active {
  border-color: var(--border-strong);
  background: var(--card);
  color: var(--ink-strong);
  font-weight: 600;
}

.view-switch button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.view-switch .count {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.collapse {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.collapse:hover {
  border-color: var(--border-strong);
  color: var(--ink);
}

.collapse:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.collapse svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
