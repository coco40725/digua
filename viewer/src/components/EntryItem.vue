<script setup lang="ts">
import { computed } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { isRouteText } from '../lib/code-text';
import type { CatalogEntry } from '../lib/entry-catalog';
import PathGroupItem from './PathGroupItem.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ entry: CatalogEntry }>();
const state = useReviewContext();
const toggles = usePathToggles();
const open = computed(() => state.openEntryKeys.value.has(props.entry.key));
const drawnCount = computed(() => props.entry.paths.filter((path) => toggles.isEnabled(path.key)).length);
const summary = computed(() => {
  const count = props.entry.paths.length + props.entry.hiddenCount;
  const tags = props.entry.isTest ? ['測試路由'] : [];

  return [...tags, `${count} 條路徑`].join(' · ');
});
</script>

<template>
  <li class="entry" :class="{ open, test: entry.isTest }">
    <button class="head" :aria-expanded="open" @click="state.toggleEntry(entry.key)">
      <span class="fold" aria-hidden="true"><UiIcon :name="open ? 'chevron-down' : 'chevron-right'" :size="12" /></span>
      <span class="text">
        <span class="title" :class="{ code: isRouteText(entry.label) }">{{ entry.label }}</span>
        <span class="summary">{{ summary }}</span>
      </span>
      <span v-if="drawnCount > 0" class="drawn" :title="`圖上畫了 ${drawnCount} 條`">{{ drawnCount }}</span>
    </button>
    <div v-if="open" class="paths">
      <div v-if="entry.paths.length > 1" class="bulk">
        <button :disabled="drawnCount === entry.paths.length" @click="toggles.applyPathChoice(entry.paths, true)">全選</button>
        <button :disabled="drawnCount === 0" @click="toggles.applyPathChoice(entry.paths, false)">全部取消</button>
      </div>
      <p v-if="entry.paths.length === 0" class="empty">從這個入口沒有往下走到別的地方。</p>
      <ol class="groups">
        <PathGroupItem v-for="group in entry.groups" :key="group.key" :group="group" />
      </ol>
      <p v-if="entry.hiddenCount > 0" class="more">還有 {{ entry.hiddenCount }} 條沒列出</p>
    </div>
  </li>
</template>

<style scoped src="./entry-item.css"></style>
