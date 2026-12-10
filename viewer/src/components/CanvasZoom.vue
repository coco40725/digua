<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useVueFlow } from '@vue-flow/core';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ flowId: string; defaultZoom: number }>();
const emit = defineEmits<{ zoom: [zoom: number]; fit: [] }>();
const { t } = useI18n();
const { zoomIn, zoomOut, getViewport, setViewport, viewport } = useVueFlow(props.flowId);

async function applyZoomStep(step: typeof zoomIn): Promise<void> {
  await step({ duration: 150 });
  emit('zoom', getViewport().zoom);
}

async function placeDefaultZoom(): Promise<void> {
  emit('zoom', props.defaultZoom);
  await setViewport({ ...getViewport(), zoom: props.defaultZoom });
}

function applyZoomInStep(): void {
  void applyZoomStep(zoomIn);
}

function applyZoomOutStep(): void {
  void applyZoomStep(zoomOut);
}

function applyDefaultZoom(): void {
  void placeDefaultZoom();
}

function emitFit(): void {
  emit('fit');
}
</script>

<template>
  <div class="zoom" role="group" :aria-label="t('canvas.zoom.group')">
    <button :aria-label="t('canvas.zoom.zoomIn')" :title="t('canvas.zoom.zoomIn')" @click="applyZoomInStep"><UiIcon name="plus" /></button>
    <button :aria-label="t('canvas.zoom.zoomOut')" :title="t('canvas.zoom.zoomOut')" @click="applyZoomOutStep"><UiIcon name="minus" /></button>
    <button class="percent" :title="t('canvas.zoom.resetTitle')" :aria-label="t('canvas.zoom.reset')" @click="applyDefaultZoom">{{ Math.round(viewport.zoom * 100) }}%</button>
    <button :aria-label="t('canvas.zoom.fit')" :title="t('canvas.zoom.fit')" @click="emitFit"><UiIcon name="fit" /></button>
  </div>
</template>

<style scoped>
.zoom {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--surface);
}

.zoom button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 30px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.zoom button:hover {
  background: var(--subtle);
  color: var(--ink);
}

.zoom .percent {
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.zoom button:last-child {
  border-bottom: 0;
}
</style>
