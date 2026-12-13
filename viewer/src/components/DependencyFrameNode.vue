<script setup lang="ts">
import { computed } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';

const props = defineProps<{ node: PlacedDependencyNode; label: string; hint?: string }>();
const emit = defineEmits<{ pickCycle: [cycleIndex: number] }>();
const frameClasses = computed((): Record<string, boolean> => (props.node.kind === 'region' ? { [props.node.region ?? 'frontend']: true } : { [props.node.kind]: true }));
const frameSize = computed(() => ({ width: `${props.node.width}px`, height: `${props.node.height}px` }));

function emitCycle(): void {
  if (props.node.cycle !== undefined) {
    emit('pickCycle', props.node.cycle);
  }
}
</script>

<template>
  <div class="dep-frame" :class="frameClasses" :style="frameSize">
    <button v-if="node.kind === 'cycle' && node.cycle !== undefined" type="button" class="label cycle-trigger nodrag nopan" :title="hint" @click.stop="emitCycle">{{ label }}</button>
    <span v-else-if="node.kind !== 'region'" class="label" :title="hint">{{ label }}</span>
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
  color: inherit;
  font-size: var(--text-base);
  font-weight: 600;
  overflow-wrap: anywhere;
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

.cycle-trigger {
  padding: 2px 8px;
  border: 1px solid color-mix(in srgb, var(--problem) 45%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--problem) 12%, var(--bg));
  font: inherit;
  cursor: pointer;
}

.cycle-trigger:hover {
  border-color: var(--problem);
  background: color-mix(in srgb, var(--problem) 22%, var(--bg));
}
</style>
