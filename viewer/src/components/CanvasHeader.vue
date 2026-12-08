<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { describeArchitecture } from '../lib/canvas-captions';
import { listFolderKeys } from '../lib/folder-tree';
import { describeUnitCaption } from '../lib/unit-summary';

const state = useReviewContext();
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
    <div v-if="state.mode.value === 'architecture'" class="expand-all">
      <span v-if="state.layoutPending.value" class="pending" role="status">排版中…</span>
      <button
        :disabled="isAllOpen"
        :title="`展開全部 ${folderKeys.length} 個資料夾；檔案還是收在「其他 N 個檔案」，點了才攤開（一次攤開 ${fileCount} 個檔案要排十幾秒）`"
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
  overflow: hidden;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  white-space: nowrap;
}

.expand-all {
  display: flex;
  gap: var(--space-2);
  margin-left: auto;
}

.expand-all button {
  height: 32px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-sm);
  cursor: pointer;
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
  margin: 0;
  font-size: var(--text-md);
  font-weight: 500;
}
</style>
