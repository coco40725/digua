<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { FocusLayout } from '../lib/canvas-tabs';
import ClassSearch from './ClassSearch.vue';
import { describeArchitecture } from '../lib/canvas-captions';
import { listFolderKeys } from '../lib/folder-tree';
import { describeUnitCaption } from '../lib/unit-summary';

const state = useReviewContext();
const FOCUS_LAYOUT_OPTIONS: readonly { value: FocusLayout; label: string; title: string }[] = [
  { value: 'split', label: '並排', title: '局部圖從右邊滑出，跟地圖並排' },
  { value: 'tabs', label: '分頁', title: '地圖和局部圖用分頁切換，各自佔滿整個畫布' },
];
const CARD_SCOPE_OPTIONS: readonly { value: boolean; label: string; title: string }[] = [
  { value: true, label: '只看改動', title: '只畫頁面、入口和有改動的卡；點卡片才長出它上下游一層的卡' },
  { value: false, label: '全部卡片', title: '畫出這條路徑經過的每一張卡' },
];
const hiddenCount = computed(() => state.canvas.value?.hiddenCount ?? 0);
const folderKeys = listFolderKeys(state.report);
const fileCount = state.fileClasses.size;
const isAllOpen = computed(() => folderKeys.every((key) => state.expandedModules.value.has(key)));
const caption = computed(() => {
  if (state.mode.value === 'architecture') {
    return describeArchitecture(state.report);
  }

  return state.selectedUnit.value ? describeUnitCaption(state.selectedUnit.value) : '';
});
</script>

<template>
  <div class="canvas-header">
    <p class="caption">{{ caption }}</p>
    <span v-if="state.layoutPending.value && state.mode.value === 'review'" class="pending" role="status">排版中…</span>
    <div v-if="state.mode.value === 'review'" class="expand-all">
      <span v-if="state.layout.changesOnly.value && hiddenCount > 0" class="hidden-note">藏了 {{ hiddenCount }} 張沒改動的卡</span>
      <div class="focus-layout" role="group" aria-label="畫布要畫哪些卡">
        <button
          v-for="option in CARD_SCOPE_OPTIONS"
          :key="option.label"
          type="button"
          :class="{ active: state.layout.changesOnly.value === option.value }"
          :aria-pressed="state.layout.changesOnly.value === option.value"
          :title="option.title"
          @click="state.layout.changesOnly.value = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <div v-if="state.mode.value === 'architecture'" class="expand-all">
      <ClassSearch />
      <span v-if="state.layoutPending.value" class="pending" role="status">排版中…</span>
      <div class="focus-layout" role="group" aria-label="局部圖的位置">
        <button
          v-for="option in FOCUS_LAYOUT_OPTIONS"
          :key="option.value"
          type="button"
          :class="{ active: state.layout.focusLayout.value === option.value }"
          :aria-pressed="state.layout.focusLayout.value === option.value"
          :title="option.title"
          @click="state.layout.focusLayout.value = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <button
        :disabled="isAllOpen"
        :title="`展開全部 ${folderKeys.length} 個資料夾；檔案還是收在「其他 N 個檔案」，點了才攤開（一次攤開 ${fileCount} 個檔案，排版要十幾秒）`"
        @click="state.applyModules([...state.expandedModules.value, ...folderKeys])"
      >
        全部展開
      </button>
      <button :disabled="state.expandedModules.value.size === 0" @click="state.applyModules([])">全部收起</button>
    </div>
  </div>
</template>

<style scoped>
.canvas-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  height: var(--bar-height);
  padding: 0 var(--space-5);
  overflow: visible;
  position: relative;
  z-index: 5;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  white-space: nowrap;
}

.expand-all {
  display: flex;
  flex: 0 1 auto;
  gap: var(--space-2);
  min-width: 0;
  margin-left: auto;
  padding-left: var(--space-3);
}

.expand-all button {
  flex: none;
  height: 32px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-sm);
  cursor: pointer;
}

.focus-layout {
  display: flex;
  flex: none;
  margin-right: var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.expand-all .focus-layout button {
  height: 30px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--muted);
}

.expand-all .focus-layout button + button {
  border-left: 1px solid var(--border-strong);
}

.expand-all .focus-layout button.active {
  background: var(--card-hover);
  color: var(--ink-strong);
  font-weight: 600;
}

.hidden-note {
  color: var(--muted);
  font-size: var(--text-sm);
  white-space: nowrap;
}

.pending {
  align-self: center;
  color: var(--muted);
  font-size: var(--text-sm);
}

.expand-all button:disabled {
  border-color: var(--border);
  background: transparent;
  color: var(--disabled);
  cursor: default;
}

.caption {
  flex: 0 1 auto;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-size: var(--text-md);
  font-weight: 500;
  text-overflow: ellipsis;
}
</style>
