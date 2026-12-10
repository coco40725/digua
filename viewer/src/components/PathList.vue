<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { groupPaths, listShownEntries, SHOWN_PATH_LIMIT, type PathGroup } from '../filter/path-groups';
import ReviewPathItem from './ReviewPathItem.vue';

const { t } = useI18n();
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

function showAllPaths(): void {
  if (unit.value) toggles.applyPathChoice(unit.value.paths, true);
}

function hideAllPaths(): void {
  if (unit.value) toggles.applyPathChoice(unit.value.paths, false);
}
</script>

<template>
  <div v-if="unit" class="path-panel">
    <div class="panel-head">
      <h3>{{ t('shell.pathList.heading') }}</h3>
      <span class="drawn">{{ t('shell.pathList.drawn', { drawn: enabledCount, total: unit.paths.length }) }}</span>
      <span v-if="unit.paths.length > 1" class="bulk">
        <button type="button" :disabled="enabledCount === unit.paths.length" @click="showAllPaths">{{ t('shell.pathList.selectAll') }}</button>
        <button type="button" :disabled="enabledCount === 0" @click="hideAllPaths">{{ t('shell.pathList.clear') }}</button>
      </span>
    </div>
    <p v-if="unit.paths.length === 0" class="empty">{{ t('shell.pathList.empty') }}</p>
    <section v-for="group in groups" :key="group.key" class="path-group" :aria-label="t('shell.pathList.groupLabel', { label: group.label, count: group.entries.length }, group.entries.length)">
      <h4>
        <button type="button" class="group-toggle" :aria-expanded="!collapsedGroups.has(group.key)" @click="toggleCollapsed(group.key)">
          <svg class="chevron" :class="{ open: !collapsedGroups.has(group.key) }" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.33 3.33 L10.67 8 L5.33 12.67" /></svg>
          {{ group.label }}<span class="group-count">{{ group.entries.length }}</span>
        </button>
      </h4>
      <ul v-if="!collapsedGroups.has(group.key)">
        <ReviewPathItem v-for="entry in listGroup(group).shown" :key="entry.path.key" :entry="entry" />
      </ul>
      <button v-if="!collapsedGroups.has(group.key) && listGroup(group).hiddenCount > 0" type="button" class="more" @click="toggleGroup(group.key)">{{ t('shell.pathList.showMore', { count: listGroup(group).hiddenCount }) }}</button>
      <button v-else-if="!collapsedGroups.has(group.key) && expandedGroups.has(group.key)" type="button" class="more" @click="toggleGroup(group.key)">{{ t('shell.pathList.showFirst', { count: SHOWN_PATH_LIMIT }) }}</button>
    </section>
  </div>
</template>

<style scoped>
.path-panel {
  padding: var(--space-2) var(--space-3) var(--space-3) 28px;
  border-bottom: 1px solid var(--border);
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
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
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
  font-weight: 500;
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
  stroke-width: 2.13;
  transition: transform 0.15s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.group-count {
  color: var(--muted);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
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
