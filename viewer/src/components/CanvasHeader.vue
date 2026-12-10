<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { FocusLayout } from '../filter/canvas-tabs';
import type { ArchitectureMap } from '../composables/useDependencyMap';
import ClassSearch from './ClassSearch.vue';
import { describeArchitecture } from '../view-data/canvas-captions';
import { listFolderKeys } from '../view-data/folder-tree';
import { describeUnitCaption } from '../view-data/unit-summary';

const state = useReviewContext();
const { t } = useI18n();
const FOCUS_LAYOUT_OPTIONS: readonly { value: FocusLayout; label: string; title: string }[] = [
  { value: 'split', label: t('canvas.header.split'), title: t('canvas.header.splitTitle') },
  { value: 'tabs', label: t('canvas.header.tabs'), title: t('canvas.header.tabsTitle') },
];
const MAP_OPTIONS: readonly { value: ArchitectureMap; label: string; title: string }[] = [
  { value: 'dependencies', label: t('canvas.header.dependencies'), title: t('canvas.header.dependenciesTitle') },
  { value: 'system', label: t('canvas.header.system'), title: t('canvas.header.systemTitle') },
];
const CARD_SCOPE_OPTIONS: readonly { value: boolean; label: string; title: string }[] = [
  { value: true, label: t('canvas.header.changesOnly'), title: t('canvas.header.changesOnlyTitle') },
  { value: false, label: t('canvas.header.allCards'), title: t('canvas.header.allCardsTitle') },
];
const hiddenCount = computed(() => state.canvas.value?.hiddenCount ?? 0);
const folderKeys = listFolderKeys(state.report);
const fileCount = state.fileClasses.size;
const isSystemMap = computed(() => !state.hasDependencyMap || state.architectureMap.value === 'system');
const isAllOpen = computed(() => folderKeys.every((key) => state.expandedModules.value.has(key)));
const caption = computed(() => {
  if (state.mode.value === 'architecture') {
    return describeArchitecture(state.report);
  }

  return state.selectedUnit.value ? describeUnitCaption(state.selectedUnit.value) : '';
});

function selectCardScope(changesOnly: boolean): void {
  state.layout.changesOnly.value = changesOnly;
}

function selectArchitectureMap(map: ArchitectureMap): void {
  state.architectureMap.value = map;
}

function selectFocusLayout(layout: FocusLayout): void {
  state.layout.focusLayout.value = layout;
}

function expandAllFolders(): void {
  state.applyModules([...state.expandedModules.value, ...folderKeys]);
}

function collapseAllFolders(): void {
  state.applyModules([]);
}
</script>

<template>
  <div class="canvas-header">
    <p class="caption">{{ caption }}</p>
    <span v-if="state.layoutPending.value && state.mode.value === 'review'" class="pending" role="status">{{ t('canvas.layoutPending') }}</span>
    <div v-if="state.mode.value === 'review'" class="expand-all">
      <span v-if="state.layout.changesOnly.value && hiddenCount > 0" class="hidden-note">{{ t('canvas.header.hiddenCards', { count: hiddenCount }, hiddenCount) }}</span>
      <div class="focus-layout" role="group" :aria-label="t('canvas.header.cardScope')">
        <button
          v-for="option in CARD_SCOPE_OPTIONS"
          :key="option.label"
          type="button"
          :class="{ active: state.layout.changesOnly.value === option.value }"
          :aria-pressed="state.layout.changesOnly.value === option.value"
          :title="option.title"
          @click="selectCardScope(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <div v-if="state.mode.value === 'architecture'" class="expand-all">
      <div v-if="state.hasDependencyMap" class="focus-layout" role="group" :aria-label="t('canvas.header.mapKind')">
        <button
          v-for="option in MAP_OPTIONS"
          :key="option.value"
          type="button"
          :class="{ active: state.architectureMap.value === option.value }"
          :aria-pressed="state.architectureMap.value === option.value"
          :title="option.title"
          @click="selectArchitectureMap(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
      <ClassSearch />
      <span v-if="state.layoutPending.value" class="pending" role="status">{{ t('canvas.layoutPending') }}</span>
      <div class="focus-layout" role="group" :aria-label="t('canvas.header.focusPosition')">
        <button
          v-for="option in FOCUS_LAYOUT_OPTIONS"
          :key="option.value"
          type="button"
          :class="{ active: state.layout.focusLayout.value === option.value }"
          :aria-pressed="state.layout.focusLayout.value === option.value"
          :title="option.title"
          @click="selectFocusLayout(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
      <button
        v-if="isSystemMap"
        :disabled="isAllOpen"
        :title="t('canvas.header.expandAllTitle', { folders: folderKeys.length, files: fileCount })"
        @click="expandAllFolders"
      >
        {{ t('canvas.header.expandAll') }}
      </button>
      <button v-if="isSystemMap" :disabled="state.expandedModules.value.size === 0" @click="collapseAllFolders">{{ t('canvas.header.collapseAll') }}</button>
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
