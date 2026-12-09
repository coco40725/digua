<script setup lang="ts">
import { computed, ref } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { groupUnitsByRoute, listShownUnits, SHOWN_UNIT_LIMIT, type UnitGroup } from '../lib/unit-groups';
import PathList from './PathList.vue';
import UnitRow from './UnitRow.vue';

const state = useReviewContext();
const headings = { page: '受影響的頁面', api: '受影響的 API' };
const countedUnits = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest));
const testUnits = computed(() => state.visibleUnits.value.filter((unit) => unit.isTest));
const collapsedKey = ref<string>();
const unitGroups = computed(() => (state.unitKind.value === 'page' ? groupUnitsByRoute(countedUnits.value) : undefined));
const collapsedGroups = ref(new Set<string>());
const expandedGroups = ref(new Set<string>());

function toggleKey(keys: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(keys);

  if (!next.delete(key)) {
    next.add(key);
  }

  return next;
}

function toggleCollapsedGroup(groupKey: string): void {
  collapsedGroups.value = toggleKey(collapsedGroups.value, groupKey);
}

function toggleExpandedGroup(groupKey: string): void {
  expandedGroups.value = toggleKey(expandedGroups.value, groupKey);
}

function hasSelection(group: UnitGroup): boolean {
  return group.units.some((member) => member.key === state.selectedKey.value);
}

function isGroupOpen(group: UnitGroup): boolean {
  return hasSelection(group) || !collapsedGroups.value.has(group.key);
}

function toggleUnit(unitKey: string): void {
  if (unitKey === state.selectedKey.value) {
    collapsedKey.value = collapsedKey.value === unitKey ? undefined : unitKey;

    return;
  }

  collapsedKey.value = undefined;
  state.selectUnit(unitKey);
}

function isExpanded(unitKey: string): boolean {
  return unitKey === state.selectedKey.value && collapsedKey.value !== unitKey;
}
</script>

<template>
  <div class="unit-list">
    <div class="heading">
      <h2>{{ headings[state.unitKind.value] }} · {{ countedUnits.length }}</h2>
      <p>依走到的改動數排序</p>
    </div>
    <p v-if="state.visibleUnits.value.length === 0" class="empty">
      {{ state.query.value ? '找不到符合的項目' : '這次的改動沒有走到這一類入口' }}
    </p>
    <template v-if="unitGroups">
      <section v-for="group in unitGroups" :key="group.key" class="unit-group" :aria-label="`${group.label}，${group.units.length} 頁`">
        <button type="button" class="group-head" :aria-expanded="isGroupOpen(group)" :disabled="hasSelection(group)" :title="hasSelection(group) ? '選中的頁面在這一組，先維持展開' : undefined" @click="toggleCollapsedGroup(group.key)">
          <svg class="chevron" :class="{ open: isGroupOpen(group) }" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5 L8 6 L4 9.5" /></svg>
          <span class="group-label">{{ group.label }}</span>
          <span class="group-count">{{ group.units.length }} 頁</span>
        </button>
        <ul v-if="isGroupOpen(group)">
          <li v-for="unit in listShownUnits(group, expandedGroups.has(group.key), state.selectedKey.value)" :key="unit.key">
            <UnitRow :unit="unit" :selected="unit.key === state.selectedKey.value" :expanded="isExpanded(unit.key)" @select="toggleUnit(unit.key)" />
            <PathList v-if="isExpanded(unit.key)" />
          </li>
        </ul>
        <button v-if="isGroupOpen(group) && group.units.length > SHOWN_UNIT_LIMIT" type="button" class="more" @click="toggleExpandedGroup(group.key)">
          {{ expandedGroups.has(group.key) ? `只顯示前 ${SHOWN_UNIT_LIMIT} 頁` : `再顯示 ${group.units.length - SHOWN_UNIT_LIMIT} 頁` }}
        </button>
      </section>
    </template>
    <ul v-else>
      <li v-for="unit in countedUnits" :key="unit.key">
        <UnitRow :unit="unit" :selected="unit.key === state.selectedKey.value" :expanded="isExpanded(unit.key)" @select="toggleUnit(unit.key)" />
        <PathList v-if="isExpanded(unit.key)" />
      </li>
    </ul>
    <template v-if="testUnits.length > 0">
      <hr>
      <ul class="tests">
        <li v-for="unit in testUnits" :key="unit.key">
          <UnitRow :unit="unit" :selected="unit.key === state.selectedKey.value" :expanded="isExpanded(unit.key)" @select="toggleUnit(unit.key)" />
          <PathList v-if="isExpanded(unit.key)" />
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.unit-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 0 var(--space-4);
}

.heading {
  display: flex;
  align-items: baseline;
  padding: var(--space-3) var(--space-4) var(--space-2);
}

h2 {
  margin: 0;
  font-size: var(--text-base);
  font-weight: 500;
}

.heading p {
  margin: 0 0 0 auto;
  color: var(--muted);
  font-size: var(--text-sm);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

hr {
  margin: 8px 16px 4px;
  border: 0;
  border-top: 1px dashed var(--border);
}

.unit-group + .unit-group {
  margin-top: var(--space-1);
}

.group-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 8px var(--space-4);
  border: 0;
  border-bottom: 1px solid var(--border);
  background: var(--subtle);
  color: var(--muted);
  font-size: var(--text-sm);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.group-head:hover:not(:disabled) {
  color: var(--ink);
}

.group-head:disabled {
  cursor: default;
}

.group-label {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-count {
  flex-shrink: 0;
  margin-left: auto;
  font-weight: 500;
}

.chevron {
  flex-shrink: 0;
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

.more {
  display: block;
  width: 100%;
  padding: 8px var(--space-4);
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--accent);
  font-size: var(--text-sm);
  text-align: left;
  cursor: pointer;
}

.empty {
  padding: 12px 16px;
  color: var(--muted);
}
</style>
