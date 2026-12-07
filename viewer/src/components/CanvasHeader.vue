<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { collectAffectedCards } from '../lib/affected-cards';
import { describeArchitecture } from '../lib/canvas-captions';
import { describeUnitCaption } from '../lib/unit-summary';

const state = useReviewContext();
const affected = collectAffectedCards(state.report, state.changes);
const moduleKeys = (state.report.system_map?.projects ?? []).flatMap((project) => project.modules.map((module) => `module:${project.name}/${module.name}`));
const caption = computed(() => {
  if (state.mode.value === 'architecture') {
    return describeArchitecture(state.report, affected);
  }

  return state.selectedUnit.value ? describeUnitCaption(state.selectedUnit.value) : '';
});
</script>

<template>
  <div class="canvas-header">
    <p class="caption">{{ caption }}</p>
    <div v-if="state.mode.value === 'architecture'" class="expand-all">
      <button :disabled="state.expandedModules.value.size === moduleKeys.length" @click="state.applyModules(moduleKeys)">全部展開</button>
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
