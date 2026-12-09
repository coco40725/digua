<script setup lang="ts">
import { computed, ref } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import PathList from './PathList.vue';
import UnitRow from './UnitRow.vue';

const state = useReviewContext();
const headings = { page: '受影響的頁面', api: '受影響的 API' };
const countedUnits = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest));
const testUnits = computed(() => state.visibleUnits.value.filter((unit) => unit.isTest));
const collapsedKey = ref<string>();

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
    <ul>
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

.empty {
  padding: 12px 16px;
  color: var(--muted);
}
</style>
