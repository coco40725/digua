<script setup lang="ts">
import { BaseEdge, EdgeLabelRenderer } from '@vue-flow/core';
import type { CSSProperties } from 'vue';
import type { DependencyTone } from '../layout/dependency-canvas';

defineProps<{ id: string; markerEnd?: string; style?: CSSProperties; path: string; labelX: number; labelY: number; count: number; title: string; tone: DependencyTone; state: 'lit' | 'faded' | 'rest' }>();
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" :style="style" />
  <EdgeLabelRenderer>
    <span
      class="dep-count nodrag nopan"
      :class="[`tone-${tone}`, `is-${state}`]"
      :style="{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }"
      :title="title"
    >{{ count }}</span>
  </EdgeLabelRenderer>
</template>

<style scoped>
.dep-count {
  position: absolute;
  z-index: 1;
  min-width: 22px;
  padding: 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  pointer-events: all;
  cursor: default;
}

.dep-count.tone-cycle {
  border-color: color-mix(in srgb, var(--problem) 70%, transparent);
  color: var(--problem);
}

.dep-count.tone-violation {
  border-color: var(--problem);
  background: var(--problem);
  color: var(--on-accent);
  font-weight: 600;
}

.dep-count.is-faded {
  opacity: 0.2;
}

.dep-count.is-lit {
  border-color: var(--accent);
}

.dep-count.is-lit.tone-violation {
  border-color: var(--problem);
}
</style>
