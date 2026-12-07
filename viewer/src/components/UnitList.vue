<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { isRouteText } from '../lib/code-text';
import type { ReviewUnit } from '../lib/review-units';
import { describeUnitCounts } from '../lib/unit-summary';
import PathList from './PathList.vue';

const state = useReviewContext();
const headings = { page: '受影響的頁面', api: '受影響的 API' };
const countedUnits = computed(() => state.visibleUnits.value.filter((unit) => !unit.isTest));
const testUnits = computed(() => state.visibleUnits.value.filter((unit) => unit.isTest));
const describeRow = (unit: ReviewUnit) => describeUnitCounts(unit);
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
        <button :class="{ selected: unit.key === state.selectedKey.value }" @click="state.selectUnit(unit.key)">
          <span class="title" :class="{ code: isRouteText(unit.title) }">{{ unit.title }}</span>
          <span class="counts">{{ describeRow(unit) }}</span>
        </button>
        <PathList v-if="unit.key === state.selectedKey.value" />
      </li>
    </ul>
    <template v-if="testUnits.length > 0">
      <hr>
      <ul class="tests">
        <li v-for="unit in testUnits" :key="unit.key">
          <button :class="{ selected: unit.key === state.selectedKey.value }" @click="state.selectUnit(unit.key)">
            <span class="title" :class="{ code: isRouteText(unit.title) }">{{ unit.title }}</span>
            <span class="counts">{{ describeRow(unit) }}</span>
          </button>
          <PathList v-if="unit.key === state.selectedKey.value" />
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

li button {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 10px var(--space-4) 10px 13px;
  border: 0;
  border-left: 3px solid transparent;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

li button:hover {
  background: var(--subtle);
}

li button.selected {
  border-left-color: var(--accent);
  background: var(--accent-soft);
}

.title {
  color: var(--ink);
  font-size: var(--text-base);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.selected .title {
  color: var(--accent);
}

.counts {
  color: var(--muted);
  font-size: var(--text-sm);
}

hr {
  margin: 8px 16px 4px;
  border: 0;
  border-top: 1px dashed var(--border);
}

.title.code {
  font-weight: 400;
}

.tests .title,
.tests .counts {
  color: var(--muted);
}

.empty {
  padding: 12px 16px;
  color: var(--muted);
}
</style>
