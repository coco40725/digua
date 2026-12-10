<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import type { CSSProperties } from 'vue';

defineProps<{ id: string; markerEnd?: string; style?: CSSProperties; path: string; title: string }>();
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" :style="style" :interaction-width="0" />
  <path class="dep-hit" :d="path">
    <title>{{ title }}</title>
  </path>
</template>

<style scoped>
.dep-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: stroke;
  cursor: default;
}
</style>
