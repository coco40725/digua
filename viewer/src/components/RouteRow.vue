<script setup lang="ts">
import type { CatalogRoute } from '../view-data/route-ends';
import BreakableText from './BreakableText.vue';

defineProps<{ route: CatalogRoute; code: boolean; drawn: boolean }>();
const emit = defineEmits<{ toggle: [] }>();

function emitToggle(): void {
  emit('toggle');
}
</script>

<template>
  <li class="route" :class="{ writes: route.writes }">
    <label>
      <input type="checkbox" :checked="drawn" @change="emitToggle">
      <span class="route-text">
        <BreakableText class="route-label" :class="{ code }" :text="route.label" />
        <span v-if="route.summary" class="route-summary">{{ route.summary }}</span>
      </span>
    </label>
  </li>
</template>

<style scoped>
.route label {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  gap: var(--space-2);
  align-items: start;
  padding: 6px var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.route label:hover {
  background: var(--card-hover);
}

.route input {
  margin: 3px 0 0;
  accent-color: var(--accent);
}

.route-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.route-label {
  color: var(--ink);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.route-label.code {
  font-family: var(--font-code);
  font-weight: 400;
}

.route-summary {
  color: var(--muted);
  font-size: 12px;
}

.route.writes .route-summary,
.route.writes:not(:has(.route-summary)) .route-label {
  color: var(--write);
}
</style>
