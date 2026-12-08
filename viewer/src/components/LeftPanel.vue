<script setup lang="ts">
import { computed } from 'vue';
import type { LeftTab } from '../composables/useLayoutPrefs';
import { useReviewContext } from '../composables/useReviewState';
import CanvasPanel from './CanvasPanel.vue';
import EntryCatalog from './EntryCatalog.vue';
import FileTree from './FileTree.vue';
import UnitList from './UnitList.vue';

const state = useReviewContext();
const tabs: { tab: LeftTab; label: string }[] = [{ tab: 'paths', label: '路徑' }, { tab: 'files', label: '檔案' }, { tab: 'canvas', label: '畫布' }];
const headings = { page: '受影響的頁面', api: '受影響的 API' };
const isArchitecture = computed(() => state.mode.value === 'architecture');
const railLabel = computed(() => {
  if (state.layout.leftTab.value === 'files') {
    return '檔案';
  }

  if (state.layout.leftTab.value === 'canvas') {
    return '畫布';
  }

  return isArchitecture.value ? '全部入口' : headings[state.unitKind.value];
});
</script>

<template>
  <aside v-if="state.layout.listCollapsed.value" class="rail">
    <button title="展開清單" @click="state.layout.listCollapsed.value = false">›</button>
    <span>{{ railLabel }}</span>
  </aside>
  <aside v-else class="left-panel">
    <header>
      <button class="collapse" title="收起清單" @click="state.layout.listCollapsed.value = true">‹</button>
      <div class="tabs" role="tablist" aria-label="左邊清單">
        <button
          v-for="option in tabs"
          :key="option.tab"
          role="tab"
          :aria-selected="state.layout.leftTab.value === option.tab"
          :class="{ active: state.layout.leftTab.value === option.tab }"
          @click="state.layout.leftTab.value = option.tab"
        >
          {{ option.label }}
        </button>
      </div>
    </header>
    <FileTree v-if="state.layout.leftTab.value === 'files'" />
    <CanvasPanel v-else-if="state.layout.leftTab.value === 'canvas'" />
    <EntryCatalog v-else-if="isArchitecture" />
    <UnitList v-else />
  </aside>
</template>

<style scoped>
.left-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 320px;
  min-height: 0;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

.rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  width: 40px;
  padding-top: 10px;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

.rail button,
.collapse {
  width: 24px;
  height: 24px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
}

.rail span {
  color: var(--muted);
  font-size: var(--text-sm);
  writing-mode: vertical-rl;
}

header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-2);
  height: var(--bar-height);
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--border);
}

.tabs {
  display: flex;
  flex: 1;
  padding: 3px;
  border-radius: 8px;
  background: var(--subtle);
}

.tabs button {
  flex: 1;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 26px;
  cursor: pointer;
}

.tabs .active {
  background: var(--surface);
  color: var(--ink);
  font-weight: 500;
  box-shadow: 0 1px 2px var(--shadow);
}
</style>
