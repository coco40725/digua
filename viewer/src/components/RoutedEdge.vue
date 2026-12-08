<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import { computed } from 'vue';
import type { EdgeModel } from '../lib/card-model';
import { formatRoutePath } from '../lib/route-path';

const props = defineProps<{ id: string; markerEnd?: string; route?: EdgeModel['route']; style?: Record<string, string> }>();
const path = computed(() => formatRoutePath(props.route ?? []));
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" :style="style" />
</template>
