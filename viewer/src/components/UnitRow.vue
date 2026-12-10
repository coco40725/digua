<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { isRouteText } from '../layout/code-text';
import type { ReviewUnit } from '../view-data/review-units';
import { listUnitFacts } from '../view-data/unit-summary';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ unit: ReviewUnit; selected: boolean; expanded: boolean }>();
const emit = defineEmits<{ select: [] }>();
const { t } = useI18n();
const facts = computed(() => listUnitFacts(props.unit));

const ariaCurrent = computed(() => (props.selected ? 'true' : undefined));
const rowTitle = computed(() => {
  if (!props.selected) return undefined;

  return props.expanded ? t('shell.unitRow.collapse') : t('shell.unitRow.expand');
});

function emitSelect(): void {
  emit('select');
}
</script>

<template>
  <button type="button" :class="{ selected, test: unit.isTest }" :aria-current="ariaCurrent" :aria-expanded="expanded" :title="rowTitle" @click="emitSelect">
    <span class="title-row">
      <BreakableText class="title" :class="{ code: isRouteText(unit.title) }" :text="unit.title" />
      <svg class="chevron" :class="{ open: expanded }" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.33 3.33 L10.67 8 L5.33 12.67" /></svg>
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
  padding: 10px var(--space-4);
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
  stroke-width: 2.13;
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
}

.fact {
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.title.code {
  font-weight: 400;
}

.test .title,
.test .fact {
  color: var(--muted);
}
</style>
