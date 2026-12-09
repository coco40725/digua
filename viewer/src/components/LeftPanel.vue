<script setup lang="ts">
import { computed } from 'vue';
import type { LeftTab } from '../composables/useLayoutPrefs';
import { useReviewContext } from '../composables/useReviewState';
import CanvasPanel from './CanvasPanel.vue';
import EntryCatalog from './EntryCatalog.vue';
import FileTree from './FileTree.vue';
import NotesPanel from './NotesPanel.vue';
import UnitList from './UnitList.vue';

const TITLES: Record<LeftTab, string> = { paths: '路徑', files: '檔案', canvas: '畫布', notes: 'agent 的筆記' };

const state = useReviewContext();
const activeTab = computed(() => (state.layout.leftTab.value === 'notes' && !state.served.value ? 'paths' : state.layout.leftTab.value));
const isArchitecture = computed(() => state.mode.value === 'architecture');
const UNIT_TITLES = { page: '受影響的頁面', api: '受影響的 API' };
const unitCount = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest).length);
const title = computed(() => (activeTab.value === 'paths' && !isArchitecture.value ? `${UNIT_TITLES[state.unitKind.value]} ${unitCount.value}` : TITLES[activeTab.value]));
</script>

<template>
  <aside v-if="!state.layout.listCollapsed.value" class="left-panel" :aria-label="title">
    <header>
      <h2 :title="activeTab === 'paths' && !isArchitecture ? '依走到的改動數排序' : undefined">{{ title }}</h2>
      <button type="button" class="collapse" title="收起側欄（再按一次左邊的圖示也可以）" aria-label="收起側欄" @click="state.layout.listCollapsed.value = true">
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
