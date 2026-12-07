<script setup lang="ts">
import { computed } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { groupPaths } from '../lib/path-groups';
import PathGroupItem from './PathGroupItem.vue';

const state = useReviewContext();
const toggles = usePathToggles();
const unit = computed(() => state.selectedUnit.value);
const groups = computed(() => (unit.value ? groupPaths(unit.value, state.report) : []));
const enabledCount = computed(() => unit.value?.paths.filter((path) => toggles.isEnabled(path.key)).length ?? 0);
</script>

<template>
  <div v-if="unit" class="path-list" @mouseleave="state.focusPath(undefined)">
    <div class="hint">
      <button class="fold" :aria-expanded="state.layout.pathsOpen.value" @click="state.layout.pathsOpen.value = !state.layout.pathsOpen.value">
        {{ state.layout.pathsOpen.value ? '▾' : '▸' }} 路徑 {{ unit.paths.length }} 條
      </button>
      <span v-if="state.layout.pathsOpen.value && unit.paths.length > 1" class="bulk">
        <button :disabled="enabledCount === unit.paths.length" @click="toggles.applyPathChoice(unit.paths, true)">全選</button>
        <button :disabled="enabledCount === 0" @click="toggles.applyPathChoice(unit.paths, false)">全部取消</button>
      </span>
    </div>
    <p v-if="state.layout.pathsOpen.value && unit.paths.length === 0" class="empty">digua 沒找到會走到這裡的入口；追不到不代表沒有影響。</p>
    <ol v-if="state.layout.pathsOpen.value" class="groups">
      <PathGroupItem v-for="group in groups" :key="group.key" :group="group" />
    </ol>
  </div>
</template>

<style scoped>
.path-list {
  padding: 0 var(--space-3) var(--space-3) var(--space-4);
  border-left: 3px solid var(--accent);
  background: color-mix(in srgb, var(--accent-soft) 45%, transparent);
}

.hint {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 32px;
}

.fold {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font-size: var(--text-sm);
  cursor: pointer;
}

.fold:hover {
  color: var(--ink);
}

.bulk {
  display: flex;
  gap: var(--space-1);
  margin-left: auto;
}

.bulk button {
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-sm);
  cursor: pointer;
}

.bulk button:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--ink);
}

.bulk button:disabled {
  border-color: var(--border);
  background: transparent;
  color: var(--disabled);
  cursor: default;
}

.empty {
  margin: 0 0 var(--space-2);
  color: var(--muted);
  font-size: var(--text-sm);
  line-height: 1.6;
}

.groups {
  margin: 0;
  padding: 0;
}
</style>
