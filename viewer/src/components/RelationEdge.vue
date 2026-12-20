<script setup lang="ts">
import { BaseEdge, getSmoothStepPath, Position } from '@vue-flow/core';
import { computed, type CSSProperties } from 'vue';
import type { RelationEnd, RelationEnds } from '../view-data/card-model';

const props = defineProps<{ id: string; sourceX: number; sourceY: number; targetX: number; targetY: number; sourcePosition: Position; targetPosition: Position; ends: RelationEnds; style?: CSSProperties }>();
const MULTIPLICITY: Record<RelationEnd, string> = { one: '1', 'zero-or-one': '0..1', 'zero-or-many': '0..*' };
const TEXT_GAP = 30;
const TEXT_LIFT = 7;
const SLOT_DROP = 20;
const CORNER = 8;
const path = computed(() => (props.ends.laneX === undefined ? getSmoothStepPath({ ...props, borderRadius: 12, offset: 32 })[0] : formatLanePath(props.ends.laneX)));

function formatLanePath(laneX: number): string {
  const rise = props.targetY - props.sourceY;
  const corner = Math.min(CORNER, Math.abs(rise) / 2);
  const down = Math.sign(rise);

  if (corner < 1) {
    return `M ${props.sourceX} ${props.sourceY} H ${props.targetX}`;
  }

  return [
    `M ${props.sourceX} ${props.sourceY}`,
    `H ${laneX - corner}`,
    `Q ${laneX} ${props.sourceY} ${laneX} ${props.sourceY + down * corner}`,
    `V ${props.targetY - down * corner}`,
    `Q ${laneX} ${props.targetY} ${laneX + corner} ${props.targetY}`,
    `H ${props.targetX}`,
  ].join(' ');
}

function placeText(endX: number, endY: number, position: Position) {
  const toward = position === Position.Left ? -1 : 1;

  return { x: endX + toward * TEXT_GAP, y: endY - TEXT_LIFT, anchor: toward < 0 ? 'end' : 'start' };
}

const sourceText = computed(() => {
  const slot = props.ends.sourceSlot;

  return slot === undefined ? undefined : { ...placeText(props.sourceX, props.sourceY + slot * SLOT_DROP, props.sourcePosition), text: MULTIPLICITY[props.ends.source] };
});
const targetText = computed(() => ({ ...placeText(props.targetX, props.targetY, props.targetPosition), text: MULTIPLICITY[props.ends.target] }));
</script>

<template>
  <BaseEdge :id="id" :path="path" :style="style" />
  <text v-if="sourceText" class="multiplicity" :x="sourceText.x" :y="sourceText.y" :text-anchor="sourceText.anchor">{{ sourceText.text }}</text>
  <text class="multiplicity" :x="targetText.x" :y="targetText.y" :text-anchor="targetText.anchor">{{ targetText.text }}</text>
</template>

<style scoped>
.multiplicity {
  fill: var(--ink);
  font-family: var(--font-code);
  font-size: 12px;
}
</style>
