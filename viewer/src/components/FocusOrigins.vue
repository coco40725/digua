<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { describeTraceStart } from '../filter/edge-trace';
import { listFocusOrigins } from '../filter/focus-origins';

const state = useReviewContext();
const { t } = useI18n();
const origins = computed(() => {
  const cards = state.focusCanvas.value?.cards ?? state.canvas.value?.cards ?? [];
  const starts = [...state.traceStarts.value.keys()].map((targetId) => ({ targetId, name: describeTraceStart(cards, targetId) }));

  return listFocusOrigins(state.report.architecture?.dependencies, starts);
});

function describePlace(scopeNames: readonly string[]): string {
  return scopeNames.length === 0 ? t('canvas.dependency.root') : scopeNames.join(' › ');
}

function showOriginOnMap(targetId: string): void {
  state.layout.canvasTab.value = 'map';
  state.locateCanvasCard(targetId);
}
</script>

<template>
  <ul v-if="origins.length > 0" class="focus-origins" :aria-label="t('canvas.focus.originsLabel')">
    <li v-for="origin in origins" :key="origin.targetId">
      <i18n-t v-if="origin.scopeNames !== undefined" keypath="canvas.focus.origin" tag="span" scope="global">
        <template #name><span class="origin-name">{{ origin.name }}</span></template>
        <template #place>
          <button type="button" class="origin-place" :aria-label="t('canvas.focus.originOpen', { place: describePlace(origin.scopeNames), name: origin.name })" @click="showOriginOnMap(origin.targetId)">{{ describePlace(origin.scopeNames) }}</button>
        </template>
      </i18n-t>
      <i18n-t v-else keypath="canvas.focus.originMissing" tag="span" scope="global">
        <template #name><span class="origin-name">{{ origin.name }}</span></template>
      </i18n-t>
    </li>
  </ul>
</template>

<style scoped>
.focus-origins {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: var(--space-1) 0 0;
  padding: 0;
  color: var(--muted);
  font-size: 12px;
  list-style: none;
}

.origin-name {
  color: var(--text);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.origin-place {
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--accent);
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.origin-place:hover {
  border-color: var(--border-strong);
  background: var(--subtle);
}
</style>
