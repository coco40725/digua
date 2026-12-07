<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { countCatalog, filterCatalog, groupCatalogSections, type CatalogFilter } from '../lib/entry-catalog';
import EntryItem from './EntryItem.vue';

const state = useReviewContext();
const filters: { filter: CatalogFilter; label: string }[] = [{ filter: 'touched', label: '這次有改到' }, { filter: 'untouched', label: '沒改到' }, { filter: 'all', label: '全部' }];
const counts = countCatalog(state.catalog);
const sections = computed(() => groupCatalogSections(filterCatalog(state.catalog, state.catalogFilter.value)));
const drawnCount = computed(() => state.architecturePathKeys.value.size);
</script>

<template>
  <div class="entry-catalog">
    <div class="filter" role="tablist" aria-label="篩選入口">
      <button
        v-for="option in filters"
        :key="option.filter"
        role="tab"
        :aria-selected="state.catalogFilter.value === option.filter"
        :class="{ active: state.catalogFilter.value === option.filter }"
        @click="state.catalogFilter.value = option.filter"
      >
        {{ option.label }}<b>{{ counts[option.filter] }}</b>
      </button>
    </div>
    <p class="tip">
      <span>勾選路徑，就會畫在架構圖上</span>
      <button v-if="drawnCount > 0" @click="state.architecturePathKeys.value = new Set()">清掉 {{ drawnCount }} 條</button>
    </p>
    <p v-if="sections.length === 0" class="empty">{{ state.catalogFilter.value === 'touched' ? '這次的改動沒有走到任何入口' : '沒有這一類的入口' }}</p>
    <section v-for="section in sections" :key="section.label">
      <h3>{{ section.label }}<span>{{ section.entries.length }}</span></h3>
      <ul>
        <EntryItem v-for="entry in section.entries" :key="entry.key" :entry="entry" />
      </ul>
    </section>
  </div>
</template>

<style scoped>
.entry-catalog {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: var(--space-4);
}

.filter {
  display: flex;
  margin: var(--space-3) var(--space-4) 0;
  padding: 3px;
  border-radius: 8px;
  background: var(--subtle);
}

.filter button {
  flex: 1;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 26px;
  white-space: nowrap;
  cursor: pointer;
}

.filter b {
  margin-left: 4px;
  color: var(--muted);
  font-weight: 500;
}

.filter .active {
  background: var(--surface);
  color: var(--ink);
  font-weight: 500;
  box-shadow: 0 1px 2px var(--shadow);
}

.filter .active b {
  color: var(--accent);
}

.tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  margin: var(--space-2) var(--space-4) 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.tip button {
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-xs);
  cursor: pointer;
}

.tip button:hover {
  border-color: var(--accent);
  color: var(--ink);
}

h3 {
  display: flex;
  gap: var(--space-2);
  align-items: baseline;
  margin: var(--space-3) 0 var(--space-1);
  padding: 0 var(--space-4);
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
}

h3 span {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  padding: var(--space-3) var(--space-4);
  color: var(--muted);
}
</style>
