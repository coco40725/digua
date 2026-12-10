<script setup lang="ts">
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';

const props = defineProps<{ node: PlacedDependencyNode; label: string; hint?: string; detail?: string }>();
const frameClasses = computed((): Record<string, boolean> => (props.node.kind === 'region' ? { [props.node.region ?? 'frontend']: true } : { [props.node.kind]: true }));
const frameSize = computed(() => ({ width: `${props.node.width}px`, height: `${props.node.height}px` }));
</script>

<template>
  <div class="dep-frame" :class="frameClasses" :style="frameSize">
    <span class="label" :title="hint">{{ label }}</span>
    <span v-if="detail" class="detail" :title="detail">{{ detail }}</span>
  </div>
</template>

<style scoped>
.dep-frame {
  box-sizing: border-box;
  border: 1px solid color-mix(in srgb, var(--region-line) 75%, transparent);
  border-radius: 12px;
  pointer-events: none;
}

.label {
  display: inline-block;
  max-width: calc(100% - 32px);
  margin: 12px 16px 0;
  overflow: hidden;
  color: inherit;
  font-size: var(--text-base);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: auto;
}

.frontend {
  --region-line: var(--frontend-line);

  background: var(--frontend-bg);
  color: var(--frontend-ink);
}

.backend {
  --region-line: var(--backend-line);

  background: var(--backend-bg);
  color: var(--backend-ink);
}

.cycle {
  --region-line: var(--problem);

  border-style: dashed;
  border-radius: 10px;
  background: transparent;
  color: var(--problem);
}

.shelf {
  border: 1px dashed var(--card-edge);
  border-radius: 10px;
  background: transparent;
  color: var(--muted);
}

.cycle .label,
.shelf .label {
  margin: 6px 12px 0;
  font-size: var(--text-xs);
  font-weight: 500;
}

.detail {
  display: block;
  box-sizing: border-box;
  max-width: min(560px, 100%);
  margin: 2px 0 0;
  padding: 0 12px;
  overflow: hidden;
  color: var(--text);
  font-size: var(--text-xs);
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: auto;
}
</style>
