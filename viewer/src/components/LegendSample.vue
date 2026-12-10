<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { findEdgeLine } from '../layout/edge-style';
import type { LegendMark } from '../filter/legend-entries';
import { THEME_COLORS } from '../layout/theme-tokens';

const props = defineProps<{ mark: LegendMark }>();
const { t } = useI18n();
const isLine = computed(() => props.mark.startsWith('line-'));
const SAMPLE_TEXT: Partial<Record<LegendMark, string>> = { 'badge-added': t('common.change.added'), 'badge-modified': t('common.change.modified'), 'badge-removed': t('common.change.removed') };
const TRACE_COLORS: Partial<Record<LegendMark, string>> = { 'line-downstream': THEME_COLORS.accent, 'line-upstream': THEME_COLORS.upstream };
const color = computed(() => TRACE_COLORS[props.mark] ?? THEME_COLORS.line);
const line = computed(() => findEdgeLine(props.mark.slice('line-'.length)));
</script>

<template>
  <svg v-if="isLine" class="sample" :class="mark" viewBox="0 0 36 12" aria-hidden="true">
    <line x1="1" y1="6" x2="28" y2="6" :stroke="color" :stroke-width="line.width" :stroke-dasharray="line.dash" />
    <path d="M28 2 L35 6 L28 10 Z" :fill="color" />
  </svg>
  <span v-else class="sample" :class="mark" aria-hidden="true">{{ SAMPLE_TEXT[mark] ?? '' }}</span>
</template>

<style scoped src="./canvas-legend.css"></style>
