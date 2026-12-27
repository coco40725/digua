<script setup lang="ts">
import { BaseEdge, getSmoothStepPath, Position } from '@vue-flow/core';
import { computed, type CSSProperties } from 'vue';
import type { RelationEnd, RelationEnds } from '../view-data/card-model';

const props = defineProps<{ id: string; sourceX: number; sourceY: number; targetX: number; targetY: number; sourcePosition: Position; targetPosition: Position; ends: RelationEnds; lit: boolean; faded: boolean; style?: CSSProperties }>();
const emit = defineEmits<{ hover: [part: 'trunk' | 'line' | undefined] }>();
const MULTIPLICITY: Record<RelationEnd, string> = { one: '1', 'zero-or-one': '0..1', 'zero-or-many': '0..*' };
const TEXT_GAP = 30;
const TEXT_LIFT = 7;
const TEXT_CENTER = 4;
const CORNER = 8;
const startY = computed(() => props.sourceY + (props.ends.sourceShift ?? 0));
const path = computed(() => (props.ends.laneX === undefined ? getSmoothStepPath({ ...props, sourceY: startY.value, borderRadius: 12, offset: 32 })[0] : formatLanePath(props.ends.laneX)));
const trunkPath = computed(() => (props.ends.laneX === undefined ? undefined : `M ${props.sourceX} ${startY.value} H ${props.ends.laneX}`));
const branchPath = computed(() => (props.ends.laneX === undefined ? path.value : `M ${props.ends.laneX} ${startY.value} V ${props.targetY} H ${props.targetX}`));

function formatLanePath(laneX: number): string {
  const rise = props.targetY - startY.value;
  const corner = Math.min(CORNER, Math.abs(rise) / 2);
  const down = Math.sign(rise);

  if (corner < 1) {
    return `M ${props.sourceX} ${startY.value} H ${props.targetX}`;
  }

  return [
    `M ${props.sourceX} ${startY.value}`,
    `H ${laneX - corner}`,
    `Q ${laneX} ${startY.value} ${laneX} ${startY.value + down * corner}`,
    `V ${props.targetY - down * corner}`,
    `Q ${laneX} ${props.targetY} ${laneX + corner} ${props.targetY}`,
    `H ${props.targetX}`,
  ].join(' ');
}

function placeText(endX: number, endY: number, position: Position) {
  const toward = position === Position.Left ? -1 : 1;

  return { x: endX + toward * TEXT_GAP, y: endY - TEXT_LIFT, anchor: toward < 0 ? 'end' : 'start' };
}

function emitTrunkHover(): void {
  emit('hover', 'trunk');
}

function emitLineHover(): void {
  emit('hover', 'line');
}

function emitHoverEnd(): void {
  emit('hover', undefined);
}

const sourceText = computed(() => {
  if (props.ends.sourceLabelled !== true && !props.lit) {
    return undefined;
  }

  return { ...placeText(props.sourceX, startY.value + TEXT_LIFT + TEXT_CENTER, props.sourcePosition), text: MULTIPLICITY[props.ends.source] };
});
const targetText = computed(() => ({ ...placeText(props.targetX, props.targetY, props.targetPosition), text: MULTIPLICITY[props.ends.target] }));
</script>

<template>
  <g class="relation" :class="{ lit, faded }">
    <BaseEdge :id="id" :path="path" :style="style" :interaction-width="0" />
    <text v-if="sourceText" class="multiplicity inline" :x="sourceText.x" :y="sourceText.y" :text-anchor="sourceText.anchor">{{ sourceText.text }}</text>
    <text class="multiplicity" :x="targetText.x" :y="targetText.y" :text-anchor="targetText.anchor">{{ targetText.text }}</text>
    <path class="hit line-hit" :d="branchPath" @click="emitLineHover" @mouseenter="emitLineHover" @mouseleave="emitHoverEnd" />
    <path v-if="trunkPath" class="hit trunk-hit" :d="trunkPath" @click="emitTrunkHover" @mouseenter="emitTrunkHover" @mouseleave="emitHoverEnd" />
  </g>
</template>

<style scoped>
.multiplicity {
  fill: var(--ink);
  font-family: var(--font-code);
  font-size: 12px;
  pointer-events: none;
}

.inline {
  paint-order: stroke;
  stroke: var(--bg);
  stroke-width: 6px;
}

.hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: stroke;
}

.faded {
  --line: color-mix(in srgb, var(--text) 25%, var(--bg));
  --ink: color-mix(in srgb, var(--text) 45%, var(--bg));
}

.faded :deep(.vue-flow__edge-path) {
  stroke: var(--line) !important;
}

.lit :deep(.vue-flow__edge-path) {
  stroke: var(--accent) !important;
  stroke-width: 3px !important;
}

.lit .multiplicity {
  fill: var(--accent);
  font-weight: 700;
}
</style>
