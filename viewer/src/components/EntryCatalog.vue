<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { groupCatalogSections } from '../lib/entry-catalog';
import EntryItem from './EntryItem.vue';

const state = useReviewContext();
const sections = groupCatalogSections(state.catalog);
const drawnCount = computed(() => state.architecturePathKeys.value.size);
</script>

<template>
  <div class="entry-catalog">
    <p class="tip">
      <span>勾選路徑，就會畫在架構圖上</span>
      <button v-if="drawnCount > 0" @click="state.architecturePathKeys.value = new Set()">清掉 {{ drawnCount }} 條</button>
    </p>
    <p v-if="sections.length === 0" class="empty">這個 repo 沒有認得的入口</p>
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
