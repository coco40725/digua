<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { hasRevealSide, type RevealSide } from '../lib/card-reveals';
import type { NeighborCard } from '../lib/card-neighbors';
import { locateTraceStart } from '../lib/edge-trace';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ targetId: string }>();
const state = useReviewContext();

const SIDE_LABELS: Record<RevealSide, string> = { up: '上游', down: '下游' };
const SHOWN_NAMES = 3;

const cards = computed(() => state.canvas.value?.cards ?? []);
const shownIds = computed(() => new Set(cards.value.map((card) => card.id)));
const cardId = computed(() => locateTraceStart(cards.value, props.targetId)?.cardId);
const neighbors = computed(() => (cardId.value === undefined ? undefined : state.canvas.value?.neighbors?.get(cardId.value)));
const canGrow = computed(() => state.mode.value === 'review' && state.layout.changesOnly.value);

function listSide(side: RevealSide): NeighborCard[] {
  return neighbors.value?.[side] ?? [];
}

function countHidden(side: RevealSide): number {
  return listSide(side).filter((neighbor) => !shownIds.value.has(neighbor.id)).length;
}

function isGrown(side: RevealSide): boolean {
  return hasRevealSide(state.cardReveals.value.get(props.targetId), side);
}

function describeNames(side: RevealSide): string {
  const names = listSide(side).map((neighbor) => neighbor.title);
  const rest = names.length - SHOWN_NAMES;

  return rest > 0 ? `${names.slice(0, SHOWN_NAMES).join('、')} 等 ${names.length} 張` : names.join('、');
}

function describeGrowAction(side: RevealSide): string {
  if (isGrown(side)) {
    return `收回長出來的${SIDE_LABELS[side]}卡片`;
  }

  return countHidden(side) > 0 ? `長出 ${countHidden(side)} 張畫面上還沒有的${SIDE_LABELS[side]}卡片` : `${SIDE_LABELS[side]}都在畫面上`;
}
</script>

<template>
  <dl v-if="neighbors" class="neighbors">
    <div v-for="side in (['up', 'down'] as const)" :key="side" class="side" :class="side">
      <dt>{{ SIDE_LABELS[side] }} {{ listSide(side).length }}</dt>
      <dd :title="listSide(side).map((neighbor) => neighbor.title).join('\n')">{{ listSide(side).length > 0 ? describeNames(side) : '沒有' }}</dd>
      <button
        v-if="canGrow && listSide(side).length > 0"
        type="button"
        class="grow"
        :class="{ grown: isGrown(side) }"
        :disabled="!isGrown(side) && countHidden(side) === 0"
        :aria-pressed="isGrown(side)"
        :title="describeGrowAction(side)"
        :aria-label="describeGrowAction(side)"
        @click="state.toggleCardReveal(targetId, side)"
      >
        <UiIcon :name="isGrown(side) ? 'minus' : 'plus'" :size="12" /><span v-if="!isGrown(side) && countHidden(side) > 0">{{ countHidden(side) }}</span>
      </button>
    </div>
  </dl>
</template>

<style scoped>
.neighbors {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0 0;
}

.side {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

dt {
  color: var(--accent);
  font-weight: 600;
  white-space: nowrap;
}

.side.up dt {
  color: var(--upstream);
}

dd {
  overflow: hidden;
  margin: 0;
  color: var(--muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grow {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-width: 28px;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}

.grow:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.grow.grown {
  border-color: var(--accent);
  color: var(--accent);
}

.grow:disabled {
  color: var(--muted);
  cursor: default;
}
</style>
