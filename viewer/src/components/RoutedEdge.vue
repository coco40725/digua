<script setup lang="ts">
import { BaseEdge } from '@vue-flow/core';
import { computed, type CSSProperties } from 'vue';
import type { EdgeModel } from '../view-data/card-model';
import { findRouteMidpoint, formatRoutePath, measureRouteLength } from '../layout/route-path';

const props = defineProps<{ id: string; markerEnd?: string; route?: EdgeModel['route']; style?: CSSProperties; label?: string }>();
const path = computed(() => formatRoutePath(props.route ?? []));
const MIN_LABELLED_LENGTH = 64;
const labelPoint = computed(() => (props.label && measureRouteLength(props.route ?? []) >= MIN_LABELLED_LENGTH ? findRouteMidpoint(props.route ?? []) : undefined));

const shownLabel = computed(() => (labelPoint.value ? props.label : undefined));
</script>

<template>
  <BaseEdge :id="id" :path="path" :marker-end="markerEnd" :style="style" :label="shownLabel" :label-x="labelPoint?.x" :label-y="labelPoint?.y" />
</template>
