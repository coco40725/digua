<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { filterFileTree } from '../filter/file-tree';
import FileFolder from './FileFolder.vue';

const { t } = useI18n();
const state = useReviewContext();
const changedOnly = computed({
  get: () => state.changedOnly.value[state.mode.value],
  set: (value: boolean) => {
    state.changedOnly.value = { ...state.changedOnly.value, [state.mode.value]: value };
  },
});
const folders = computed(() => filterFileTree(state.fileTree, changedOnly.value));
const changedFiles = state.fileTree.reduce((sum, folder) => sum + folder.changedCount, 0);
</script>

<template>
  <div class="file-tree">
    <div class="heading">
      <span>{{ t('shell.fileTree.changedFiles', { count: changedFiles }, changedFiles) }}</span>
      <label>
        <input v-model="changedOnly" type="checkbox">
        {{ t('shell.fileTree.changedOnly') }}
      </label>
    </div>
    <p v-if="folders.length === 0" class="empty">{{ t('shell.fileTree.noChanges') }}</p>
    <ul role="tree" :aria-label="t('shell.fileTree.treeLabel')">
      <FileFolder v-for="folder in folders" :key="folder.key" :folder="folder" :depth="0" />
    </ul>
  </div>
</template>

<style scoped>
.file-tree {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: var(--space-4);
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4) var(--space-2);
  color: var(--muted);
  font-size: var(--text-sm);
}

label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text);
  cursor: pointer;
}

input {
  accent-color: var(--accent);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  padding: var(--space-3) var(--space-4);
  color: var(--muted);
}
</style>
