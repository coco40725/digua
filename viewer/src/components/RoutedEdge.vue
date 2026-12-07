<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import { computed } from 'vue';
import { useCanvasContext } from '../composables/useCanvasContext';
import { formatRoutePath } from '../lib/route-path';

const props = defineProps<{ id: string; markerEnd?: string }>();
const context = useCanvasContext();
const path = computed(() => formatRoutePath(context.canvas.value?.edges.find((edge) => edge.id === props.id)?.route ?? []));
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" />
</template>
