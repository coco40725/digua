<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import type { CSSProperties } from 'vue';

defineProps<{ id: string; style?: CSSProperties; path: string }>();
</script>

<template>
  <BaseEdge :id="id" class="dep-trunk" :path="path" :style="style" :interaction-width="0" />
</template>

<style scoped>
.dep-trunk {
  stroke-linecap: round;
  pointer-events: none;
}
</style>
