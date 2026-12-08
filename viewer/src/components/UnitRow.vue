<script setup lang="ts">
import { computed } from 'vue';
import { isRouteText } from '../lib/code-text';
import type { ReviewUnit } from '../lib/review-units';
import { listUnitFacts } from '../lib/unit-summary';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ unit: ReviewUnit; selected: boolean }>();
const emit = defineEmits<{ select: [] }>();
const facts = computed(() => listUnitFacts(props.unit));
</script>

<template>
  <button type="button" :class="{ selected, test: unit.isTest }" :aria-current="selected ? 'true' : undefined" @click="emit('select')">
    <BreakableText class="title" :class="{ code: isRouteText(unit.title) }" :text="unit.title" />
    <span class="facts">
      <span v-for="fact in facts" :key="fact.text" class="fact" :class="fact.tone">{{ fact.text }}</span>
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

.fact.write {
  background: color-mix(in srgb, var(--write) 16%, transparent);
  color: var(--write);
}

.title.code {
  font-weight: 500;
}

.test .title,
.test .fact {
  color: var(--muted);
}
</style>
