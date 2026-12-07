<script setup lang="ts">
import { computed } from 'vue';
import type { LegendMark } from '../lib/legend-entries';

const props = defineProps<{ mark: LegendMark }>();
const isLine = computed(() => props.mark.startsWith('line-'));
const SAMPLE_TEXT: Partial<Record<LegendMark, string>> = { 'badge-added': '新增', 'badge-modified': '修改', 'badge-removed': '刪除' };
</script>

<template>
  <svg v-if="isLine" class="sample" :class="mark" viewBox="0 0 36 12" aria-hidden="true">
    <line x1="1" y1="6" x2="28" y2="6" />
    <path d="M28 2 L35 6 L28 10 Z" />
  </svg>
  <span v-else class="sample" :class="mark" aria-hidden="true">{{ SAMPLE_TEXT[mark] ?? '' }}</span>
</template>

<style scoped src="./canvas-legend.css"></style>
