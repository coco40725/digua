<script setup lang="ts">
import BreakableText from './BreakableText.vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFileFocus } from '../composables/useFileFocus';
import { useReviewContext } from '../composables/useReviewState';
import type { TreeFile, TreeFolder } from '../filter/file-tree';
import { CHANGE_LABELS } from '../view-data/labels';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ folder: TreeFolder; depth: number; parentScope?: string }>();
const { t } = useI18n();
const state = useReviewContext();
const focus = useFileFocus();
const open = computed(() => state.openFolders.value.has(props.folder.key));
const TONE_LABELS = { added: CHANGE_LABELS.added, modified: CHANGE_LABELS.body, removed: CHANGE_LABELS.removed };
const formatIndent = (level: number) => ({ paddingLeft: `${12 + level * 14}px` });
const folderScope = computed(() => (state.mode.value === 'architecture' ? state.findFolderScope(props.folder, state.fileClasses, props.depth === 0) : undefined));
const canOpenLevel = computed(() => folderScope.value !== undefined && folderScope.value !== props.parentScope);
const passedScope = computed(() => folderScope.value ?? props.parentScope);

function describeFile(file: TreeFile): string {
  if (focus.isLocatable(file.path)) {
    return file.path;
  }

  return state.mode.value === 'architecture' ? t('shell.fileFolder.notOnArchitecture') : t('shell.fileFolder.notOnUnit');
}

const foldIcon = computed((): UiIconName => (open.value ? 'chevron-down' : 'chevron-right'));

function toggleFolder(): void {
  state.toggleFolder(props.folder.key);
}

function openFolderScope(): void {
  if (folderScope.value !== undefined) {
    focus.openFolderLevel(folderScope.value);
  }
}
</script>

<template>
  <li role="treeitem" :aria-expanded="open">
    <div class="folder-line">
      <button class="row folder" :style="formatIndent(depth)" @click="toggleFolder">
        <span class="fold" aria-hidden="true"><UiIcon :name="foldIcon" :size="12" /></span>
        <BreakableText class="name" :class="{ project: depth === 0 }" :text="folder.name" />
        <span v-if="folder.changedCount > 0" class="count" :title="t('shell.fileTree.changedFiles', { count: folder.changedCount }, folder.changedCount)">{{ folder.changedCount }}</span>
      </button>
      <button
        v-if="canOpenLevel"
        type="button"
        class="open-level"
        :title="t('shell.fileFolder.openLevel', { name: folder.name })"
        :aria-label="t('shell.fileFolder.openLevel', { name: folder.name })"
        @click="openFolderScope"
      >
        <UiIcon name="arrow-right" :size="12" />
      </button>
    </div>
    <ul v-if="open" role="group">
      <FileFolder v-for="child in folder.folders" :key="child.key" :folder="child" :depth="depth + 1" :parent-scope="passedScope" />
      <li v-for="file in folder.files" :key="file.path" role="treeitem">
        <button
          class="row file"
          :class="[file.tone, { active: state.activeFile.value === file.path, muted: !focus.isLocatable(file.path) }]"
          :style="formatIndent(depth + 1)"
          :title="describeFile(file)"
          :aria-disabled="!focus.isLocatable(file.path)"
          @click="focus.selectFile(file.path)"
        >
          <span class="dot" aria-hidden="true" />
          <BreakableText class="name" :text="file.name" />
          <span v-if="file.tone" class="tone">{{ TONE_LABELS[file.tone] }}</span>
        </button>
      </li>
    </ul>
  </li>
</template>

<style scoped src="./file-folder.css"></style>
