<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { groupPaths, listShownEntries, SHOWN_PATH_LIMIT, type PathGroup } from '../lib/path-groups';
import ReviewPathItem from './ReviewPathItem.vue';

const state = useReviewContext();
const toggles = usePathToggles();
const unit = computed(() => state.selectedUnit.value);
const groups = computed(() => (unit.value ? groupPaths(unit.value) : []));
const enabledCount = computed(() => unit.value?.paths.filter((path) => toggles.isEnabled(path.key)).length ?? 0);
const expandedGroups = ref(new Set<string>());
const collapsedGroups = ref(new Set<string>());

function toggleCollapsed(groupKey: string): void {
  const next = new Set(collapsedGroups.value);

  if (!next.delete(groupKey)) {
    next.add(groupKey);
  }

  collapsedGroups.value = next;
}

function listGroup(group: PathGroup) {
  return listShownEntries(group.entries, toggles.isEnabled, expandedGroups.value.has(group.key));
}

function toggleGroup(groupKey: string): void {
  const next = new Set(expandedGroups.value);

  if (!next.delete(groupKey)) {
    next.add(groupKey);
  }

  expandedGroups.value = next;
}
</script>

<template>
  <div v-if="unit" class="path-panel">
    <div class="panel-head">
      <h3>這頁經過的入口</h3>
      <span class="drawn">已畫 {{ enabledCount }}／{{ unit.paths.length }}</span>
      <span v-if="unit.paths.length > 1" class="bulk">
        <button type="button" :disabled="enabledCount === unit.paths.length" @click="toggles.applyPathChoice(unit.paths, true)">全選</button>
        <button type="button" :disabled="enabledCount === 0" @click="toggles.applyPathChoice(unit.paths, false)">清除</button>
      </span>
    </div>
    <p v-if="unit.paths.length === 0" class="empty">digua 沒找到會走到這裡的入口；追不到不代表沒有影響。</p>
    <section v-for="group in groups" :key="group.key" class="path-group" :aria-label="`${group.label}，${group.entries.length} 條`">
      <h4>
        <button type="button" class="group-toggle" :aria-expanded="!collapsedGroups.has(group.key)" @click="toggleCollapsed(group.key)">
          <svg class="chevron" :class="{ open: !collapsedGroups.has(group.key) }" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5 L8 6 L4 9.5" /></svg>
          {{ group.label }}<span class="group-count">{{ group.entries.length }}</span>
        </button>
      </h4>
      <ul v-if="!collapsedGroups.has(group.key)">
        <ReviewPathItem v-for="entry in listGroup(group).shown" :key="entry.path.key" :entry="entry" />
      </ul>
      <button v-if="!collapsedGroups.has(group.key) && listGroup(group).hiddenCount > 0" type="button" class="more" @click="toggleGroup(group.key)">再顯示 {{ listGroup(group).hiddenCount }} 條</button>
      <button v-else-if="!collapsedGroups.has(group.key) && expandedGroups.has(group.key)" type="button" class="more" @click="toggleGroup(group.key)">只顯示前 {{ SHOWN_PATH_LIMIT }} 條</button>
    </section>
  </div>
</template>

<style scoped>
.path-panel {
  padding: var(--space-2) var(--space-3) var(--space-3) var(--space-4);
  border-top: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  background: color-mix(in srgb, var(--accent-soft) 45%, transparent);
}

.panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-2);
  padding: var(--space-1) 0 var(--space-2);
}

h3 {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.drawn {
  color: var(--muted);
  font-size: 12px;
}

.bulk {
  display: flex;
  gap: var(--space-2);
  margin-left: auto;
}

.bulk button,
.more {
  padding: 2px 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.bulk button:disabled {
  color: var(--disabled);
  cursor: default;
}

.bulk button:hover:not(:disabled),
.more:hover {
  text-decoration: underline;
}

.empty {
  margin: 0 0 var(--space-2);
  color: var(--muted);
  font-size: var(--text-sm);
  line-height: 1.6;
}

.path-group + .path-group {
  margin-top: var(--space-3);
}

h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 var(--space-1);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.group-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px 2px 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  cursor: pointer;
}

.group-toggle:hover {
  color: var(--ink);
}

.chevron {
  width: 10px;
  height: 10px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.6;
  transition: transform 0.15s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.group-count {
  padding: 0 6px;
  border-radius: 9px;
  background: var(--subtle);
  color: var(--text);
  font-weight: 500;
  line-height: 18px;
}

ul {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.more {
  margin: var(--space-1) 0 0 var(--space-2);
}
</style>
