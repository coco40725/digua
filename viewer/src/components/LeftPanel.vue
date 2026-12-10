<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LeftTab } from '../composables/useLayoutPrefs';
import { useReviewContext } from '../composables/useReviewState';
import CanvasPanel from './CanvasPanel.vue';
import EntryCatalog from './EntryCatalog.vue';
import FileTree from './FileTree.vue';
import NotesPanel from './NotesPanel.vue';
import UnitList from './UnitList.vue';

const { t } = useI18n();
const TITLES: Record<LeftTab, string> = { paths: t('shell.tabs.paths'), files: t('shell.tabs.files'), canvas: t('shell.tabs.canvas'), notes: t('shell.tabs.notes') };

const state = useReviewContext();
const activeTab = computed(() => (state.layout.leftTab.value === 'notes' && !state.served.value ? 'paths' : state.layout.leftTab.value));
const isArchitecture = computed(() => state.mode.value === 'architecture');
const UNIT_TITLE_KEYS = { page: 'shell.leftPanel.affectedPages', api: 'shell.leftPanel.affectedApis' } as const;
const unitCount = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest).length);
const isUnitList = computed(() => activeTab.value === 'paths' && !isArchitecture.value);
const title = computed(() => (isUnitList.value ? t(UNIT_TITLE_KEYS[state.unitKind.value], { count: unitCount.value }) : TITLES[activeTab.value]));
const titleHint = computed(() => (isUnitList.value ? t('shell.leftPanel.sortHint') : undefined));

function collapseList(): void {
  state.layout.listCollapsed.value = true;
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
    <FileTree v-if="activeTab === 'files'" />
    <CanvasPanel v-else-if="activeTab === 'canvas'" />
    <NotesPanel v-else-if="activeTab === 'notes'" />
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
