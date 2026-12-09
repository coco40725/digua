<script setup lang="ts">
import { computed } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { isRouteText } from '../lib/code-text';
import type { CatalogEntry } from '../lib/entry-catalog';
import type { CatalogRoute } from '../lib/route-ends';
import RouteRow from './RouteRow.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ entry: CatalogEntry }>();
const state = useReviewContext();
const toggles = usePathToggles();
const open = computed(() => state.openEntryKeys.value.has(props.entry.key));
const drawnCount = computed(() => props.entry.routes.filter((route) => isDrawn(route)).length);
const summary = computed(() => [...(props.entry.isTest ? ['測試路由'] : []), props.entry.summary].join(' · '));
const emptyText = computed(() => (props.entry.kind === 'page' ? '這頁沒有打到後端 API' : '沒有走到資料表或外部服務'));

function isDrawn(route: CatalogRoute): boolean {
  return route.paths.length > 0 && route.paths.every((path) => toggles.isEnabled(path.key));
}
</script>

<template>
  <li class="entry" :class="{ open, test: entry.isTest }">
    <button class="head" :aria-expanded="open" @click="state.toggleEntry(entry.key)">
      <span class="fold" aria-hidden="true"><UiIcon :name="open ? 'chevron-down' : 'chevron-right'" :size="12" /></span>
      <span class="text">
        <span class="title" :class="{ code: isRouteText(entry.label) }">{{ entry.label }}</span>
        <span class="summary">{{ summary }}</span>
      </span>
      <span v-if="drawnCount > 0" class="drawn" :title="`畫了 ${drawnCount} 條`">{{ drawnCount }}</span>
    </button>
    <div v-if="open" class="paths">
      <p v-if="entry.routes.length === 0" class="empty">{{ emptyText }}</p>
      <ul class="routes">
        <RouteRow v-for="route in entry.routes" :key="route.key" :route="route" :code="entry.kind === 'page'" :drawn="isDrawn(route)" @toggle="toggles.applyPathChoice(route.paths, !isDrawn(route))" />
      </ul>
    </div>
  </li>
</template>

<style scoped src="./entry-item.css"></style>
