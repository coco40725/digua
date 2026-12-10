<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { findDependencyLine } from '../layout/dependency-edge-style';
import type { DependencyTone } from '../layout/dependency-canvas';
import { findEdgeLine } from '../layout/edge-style';
import type { LegendMark } from '../filter/legend-entries';
import { THEME_COLORS } from '../layout/theme-tokens';

const props = defineProps<{ mark: LegendMark }>();
const { t } = useI18n();
const DEPENDENCY_PREFIX = 'dependency-';
const isLine = computed(() => props.mark.startsWith('line-') || props.mark.startsWith(DEPENDENCY_PREFIX));
const SAMPLE_TEXT: Partial<Record<LegendMark, string>> = { 'badge-added': t('common.change.added'), 'badge-modified': t('common.change.modified'), 'badge-removed': t('common.change.removed'), 'cell-cycle': '3', 'cell-cut': '1', 'cell-plain': '5', 'cell-outside': '2', 'cell-violation': '1' };
const TRACE_COLORS: Partial<Record<LegendMark, string>> = { 'line-downstream': THEME_COLORS.accent, 'line-upstream': THEME_COLORS.upstream };
const dependencyLine = computed(() => (props.mark.startsWith(DEPENDENCY_PREFIX) ? findDependencyLine(props.mark.slice(DEPENDENCY_PREFIX.length) as DependencyTone) : undefined));
const color = computed(() => dependencyLine.value?.color ?? TRACE_COLORS[props.mark] ?? THEME_COLORS.line);
const line = computed(() => dependencyLine.value ?? findEdgeLine(props.mark.slice('line-'.length)));
</script>

<template>
  <svg v-if="isLine" class="sample" :class="mark" viewBox="0 0 36 12" aria-hidden="true">
    <line x1="1" y1="6" x2="28" y2="6" :stroke="color" :stroke-width="line.width" :stroke-dasharray="line.dash" />
    <path d="M28 2 L35 6 L28 10 Z" :fill="color" />
  </svg>
  <span v-else class="sample" :class="mark" aria-hidden="true">{{ SAMPLE_TEXT[mark] ?? '' }}</span>
</template>

<style scoped src="./canvas-legend.css"></style>
