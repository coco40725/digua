<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { groupUnitsByRoute, listShownUnits, SHOWN_UNIT_LIMIT, type UnitGroup } from '../filter/unit-groups';
import PathList from './PathList.vue';
import UnitRow from './UnitRow.vue';

const { t } = useI18n();
const state = useReviewContext();
const countedUnits = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest));
const testUnits = computed(() => state.visibleUnits.value.filter((unit) => unit.isTest));
const expandedKey = ref<string>();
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
    expandedKey.value = expandedKey.value === unitKey ? undefined : unitKey;

    return;
  }

  expandedKey.value = undefined;
  state.selectUnit(unitKey);
}

function isExpanded(unitKey: string): boolean {
  return unitKey === state.selectedKey.value && expandedKey.value === unitKey;
}

const emptyText = computed(() => (state.query.value ? t('shell.unitList.noMatch') : t('shell.unitList.noUnits')));

function describeGroupLock(group: UnitGroup): string | undefined {
  return hasSelection(group) ? t('shell.unitList.groupLocked') : undefined;
}

function describeMoreLabel(group: UnitGroup): string {
  if (expandedGroups.value.has(group.key)) {
    return t('shell.unitList.showFirst', { count: SHOWN_UNIT_LIMIT });
  }

  return t('shell.unitList.showMore', { count: group.units.length - SHOWN_UNIT_LIMIT });
}
</script>

<template>
  <div class="unit-list">
    <p v-if="state.visibleUnits.value.length === 0" class="empty">
      {{ emptyText }}
    </p>
    <template v-if="unitGroups">
      <section v-for="group in unitGroups" :key="group.key" class="unit-group" :aria-label="t('shell.unitList.groupLabel', { label: group.label, count: group.units.length }, group.units.length)">
        <button v-if="group.units.length > 1" type="button" class="group-head" :aria-expanded="isGroupOpen(group)" :disabled="hasSelection(group)" :title="describeGroupLock(group)" @click="toggleCollapsedGroup(group.key)">
          <svg class="chevron" :class="{ open: isGroupOpen(group) }" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.33 3.33 L10.67 8 L5.33 12.67" /></svg>
          <span class="group-label">{{ group.label }}</span>
          <span class="group-count">{{ group.units.length }}</span>
        </button>
        <ul v-if="group.units.length === 1 || isGroupOpen(group)">
          <li v-for="unit in listShownUnits(group, expandedGroups.has(group.key), state.selectedKey.value)" :key="unit.key">
            <UnitRow :unit="unit" :selected="unit.key === state.selectedKey.value" :expanded="isExpanded(unit.key)" @select="toggleUnit(unit.key)" />
            <PathList v-if="isExpanded(unit.key)" />
          </li>
        </ul>
        <button v-if="isGroupOpen(group) && group.units.length > SHOWN_UNIT_LIMIT" type="button" class="more" @click="toggleExpandedGroup(group.key)">
          {{ describeMoreLabel(group) }}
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
  padding: 10px var(--space-4) 4px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-code);
  font-size: 12px;
  font-weight: 400;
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
  stroke-width: 2.13;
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
