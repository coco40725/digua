<script setup lang="ts">
import { computed } from 'vue';
import { isRouteText } from '../lib/code-text';
import type { ReviewUnit } from '../lib/review-units';
import { listUnitFacts } from '../lib/unit-summary';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ unit: ReviewUnit; selected: boolean; expanded: boolean }>();
const emit = defineEmits<{ select: [] }>();
const facts = computed(() => listUnitFacts(props.unit));
</script>

<template>
  <button type="button" :class="{ selected, test: unit.isTest }" :aria-current="selected ? 'true' : undefined" :aria-expanded="expanded" :title="selected ? (expanded ? '收起這頁的路徑' : '展開這頁的路徑') : undefined" @click="emit('select')">
    <span class="title-row">
      <BreakableText class="title" :class="{ code: isRouteText(unit.title) }" :text="unit.title" />
      <svg class="chevron" :class="{ open: expanded }" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5 L8 6 L4 9.5" /></svg>
    </span>
    <span class="facts">
      <span v-for="fact in facts" :key="fact.text" class="fact">{{ fact.text }}</span>
    </span>
  </button>
</template>

<style scoped>
button {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 12px var(--space-4);
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  text-align: left;
  cursor: pointer;
}

button:hover {
  background: var(--subtle);
}

button.selected {
  background: var(--accent-soft);
  outline: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: -1px;
}

.title-row {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.title-row .title {
  flex: 1;
  min-width: 0;
}

.chevron {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  margin-top: 5px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.6;
  transition: transform 0.15s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.title {
  color: var(--ink);
  font-size: var(--text-base);
  font-weight: 500;
  overflow-wrap: anywhere;
}

button.selected .title {
  color: var(--accent);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.fact {
  padding: 0 8px;
  border-radius: 10px;
  background: var(--subtle);
  color: var(--text);
  font-size: 12px;
  line-height: 20px;
}

.title.code {
  font-weight: 500;
}

.test .title,
.test .fact {
  color: var(--muted);
}
</style>
