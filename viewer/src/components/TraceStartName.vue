<script setup lang="ts">
import type { TraceStartParts } from '../filter/edge-trace';
import BreakableText from './BreakableText.vue';

defineProps<{ parts: TraceStartParts }>();
</script>

<template>
  <button type="button" class="pick-name">
    <BreakableText class="pick-main" :text="parts.name" />
    <BreakableText v-if="parts.owner" class="pick-owner" :text="parts.owner" />
  </button>
</template>

<style scoped>
.pick-name {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 2px 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.pick-main,
.pick-owner {
  overflow-wrap: anywhere;
  line-height: 1.35;
}

.pick-main {
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}

.pick-owner {
  color: var(--muted);
  font-size: 12px;
}
</style>
