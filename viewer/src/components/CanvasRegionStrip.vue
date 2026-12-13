<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { listScreenRegionLanes, type RegionExtent, type ScreenRegionLane } from '../layout/region-lanes';

const props = defineProps<{ flowId: string; extents: readonly RegionExtent[] }>();
const { t } = useI18n();
const { viewport, dimensions, fitBounds } = useVueFlow(props.flowId);
const FOCUS_DURATION_MS = 240;

const lanes = computed(() => listScreenRegionLanes(props.extents, viewport.value, dimensions.value));

function describeLaneStyle(lane: ScreenRegionLane): Record<string, string> {
  return { left: `${lane.left}px`, top: `${lane.top}px` };
}

function describeLaneClasses(lane: ScreenRegionLane): [string, { pinned: boolean; compact: boolean }] {
  return [lane.region, { pinned: lane.pinned, compact: !lane.showLabel }];
}

function focusLane(lane: ScreenRegionLane): void {
  void fitBounds(lane.bounds, { padding: 0.08, duration: FOCUS_DURATION_MS });
}
</script>

<template>
  <div v-if="lanes.length > 0" class="region-strip" role="navigation" :aria-label="t('canvas.regionStrip.label')">
    <button
      v-for="lane in lanes"
      :key="lane.key"
      type="button"
      class="lane"
      :class="describeLaneClasses(lane)"
      :style="describeLaneStyle(lane)"
      :title="t('canvas.regionStrip.focusRegion', { label: lane.label })"
      :aria-label="t('canvas.regionStrip.focusRegion', { label: lane.label })"
      @click="focusLane(lane)"
    >
      <span class="dot" aria-hidden="true" />
      <span v-if="lane.showLabel" class="name">{{ lane.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.region-strip {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.lane {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--lane-line) 75%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--lane-line) 18%, var(--surface));
  color: var(--lane-ink);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  pointer-events: auto;
  cursor: pointer;
}

.lane.pinned {
  border-color: var(--lane-line);
  background: color-mix(in srgb, var(--surface) 92%, var(--lane-line));
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 8px var(--shadow);
}

.lane.compact {
  padding: 0 7px;
}

.lane:hover {
  border-color: var(--lane-ink);
  background: color-mix(in srgb, var(--lane-line) 30%, var(--surface));
  color: var(--ink-strong);
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--lane-ink);
}

.name {
  white-space: nowrap;
}

.frontend {
  --lane-line: var(--frontend-line);
  --lane-ink: var(--frontend-ink);
}

.backend {
  --lane-line: var(--backend-line);
  --lane-ink: var(--backend-ink);
}

.database {
  --lane-line: var(--database-line);
  --lane-ink: var(--database-ink);
}

.external {
  --lane-line: var(--external-line);
  --lane-ink: var(--external-ink);
}
</style>
