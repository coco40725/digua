<script setup lang="ts">
import type { RuleRow } from '../filter/rule-groups';

defineProps<{ ruleRows: readonly RuleRow[] }>();
</script>

<template>
  <ul class="rule-rows">
    <li v-for="row in ruleRows" :key="row.names.join('|')" class="rule-row" :class="{ single: row.note === '' }">
      <span class="rule-names"><code v-for="name in row.names" :key="name">{{ name }}</code></span>
      <span v-if="row.note" class="rule-note">{{ row.note }}</span>
    </li>
  </ul>
</template>

<style scoped>
.rule-rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rule-row {
  display: grid;
  grid-template-columns: minmax(0, 300px) minmax(0, 1fr);
  align-items: baseline;
  gap: 2px var(--space-5);
  padding: 10px 0;
  border-top: 1px solid var(--border);
}

.rule-row.single {
  grid-template-columns: minmax(0, 1fr);
}

.rule-names {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rule-names code {
  color: var(--ink-strong);
  font-family: var(--font-code);
  font-size: var(--text-xs);
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.rule-note {
  color: var(--ink);
  font-size: var(--text-sm);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

@container (max-width: 760px) {
  .rule-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
