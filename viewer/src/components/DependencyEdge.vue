<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import type { CSSProperties } from 'vue';

const props = defineProps<{ id: string; edgeKey: string; markerEnd?: string; style?: CSSProperties; path: string; title: string }>();
const emit = defineEmits<{ pick: [selectionId: string] }>();

function emitPick(): void {
  emit('pick', props.edgeKey);
}
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" :style="style" :interaction-width="0" />
  <path class="dep-hit" :d="path" role="button" tabindex="0" :aria-label="title" @click.stop="emitPick" @keydown.enter="emitPick">
    <title>{{ title }}</title>
  </path>
</template>

<style scoped>
.dep-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: stroke;
  cursor: pointer;
}

.dep-hit:focus {
  outline: none;
}

.dep-hit:focus-visible {
  stroke: color-mix(in srgb, var(--accent) 35%, transparent);
}
</style>
