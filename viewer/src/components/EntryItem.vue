<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { isRouteText } from '../layout/code-text';
import type { CatalogEntry } from '../view-data/entry-catalog';
import type { CatalogRoute } from '../view-data/route-ends';
import RouteRow from './RouteRow.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ entry: CatalogEntry }>();
const { t } = useI18n();
const state = useReviewContext();
const toggles = usePathToggles();
const open = computed(() => state.openEntryKeys.value.has(props.entry.key));
const drawnCount = computed(() => props.entry.routes.filter((route) => isDrawn(route)).length);
const summary = computed(() => [...(props.entry.isTest ? [t('shell.entryItem.testRoute')] : []), props.entry.summary].join(' · '));
const emptyText = computed(() => (props.entry.kind === 'page' ? t('shell.entryItem.noApi') : t('shell.entryItem.noTables')));

function isDrawn(route: CatalogRoute): boolean {
  return route.paths.length > 0 && route.paths.every((path) => toggles.isEnabled(path.key));
}

const foldIcon = computed((): UiIconName => (open.value ? 'chevron-down' : 'chevron-right'));

function toggleEntry(): void {
  state.toggleEntry(props.entry.key);
}
</script>

<template>
  <li class="entry" :class="{ open, test: entry.isTest }">
    <button class="head" :aria-expanded="open" @click="toggleEntry">
      <span class="fold" aria-hidden="true"><UiIcon :name="foldIcon" :size="12" /></span>
      <span class="text">
        <span class="title" :class="{ code: isRouteText(entry.label) }">{{ entry.label }}</span>
        <span class="summary">{{ summary }}</span>
      </span>
      <span v-if="drawnCount > 0" class="drawn" :title="t('shell.entryItem.drawn', { count: drawnCount }, drawnCount)">{{ drawnCount }}</span>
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
