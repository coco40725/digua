<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { CardNeighbors, NeighborCard } from '../view-data/card-neighbors';
import { locateTraceStart } from '../filter/edge-trace';
import UiIcon, { type UiIconName } from './UiIcon.vue';

type NeighborSide = keyof CardNeighbors;

const props = defineProps<{ targetId: string }>();
const state = useReviewContext();
const { t } = useI18n();

const SIDES: readonly NeighborSide[] = ['up', 'down'];
const SIDE_LABELS: Record<NeighborSide, string> = { up: t('details.neighbors.upstream'), down: t('details.neighbors.downstream') };

const isFocus = computed(() => state.mode.value === 'architecture');
const sourceCanvas = computed(() => (isFocus.value ? state.focusCanvas.value : state.canvas.value));
const cards = computed(() => sourceCanvas.value?.cards ?? []);
const shownIds = computed(() => new Set(cards.value.map((card) => card.id)));
const cardId = computed(() => locateTraceStart(cards.value, props.targetId)?.cardId);
const neighbors = computed(() => (cardId.value === undefined ? undefined : sourceCanvas.value?.neighbors?.get(cardId.value)));
const canToggle = computed(() => (isFocus.value ? !state.isRouteView.value : state.mode.value === 'review' && state.layout.changesOnly.value));

function listSide(side: NeighborSide): NeighborCard[] {
  return neighbors.value?.[side] ?? [];
}

function isShown(neighbor: NeighborCard): boolean {
  return isFocus.value ? !state.hiddenFocusCards.value.has(neighbor.id) : shownIds.value.has(neighbor.id);
}

function isLocked(neighbor: NeighborCard): boolean {
  return !isFocus.value && isShown(neighbor) && !state.cardPins.value.has(neighbor.id);
}

function toggleNeighbor(neighbor: NeighborCard): void {
  if (isFocus.value) {
    state.toggleFocusCard(neighbor.id);
  } else {
    state.toggleCardPin(neighbor.id, props.targetId);
  }
}

function addSideCards(side: NeighborSide): void {
  if (isFocus.value) {
    state.removeHiddenFocusCards(listHiddenIds(side));
  } else {
    state.addCardPins(listHiddenIds(side), props.targetId);
  }
}

function listHiddenIds(side: NeighborSide): string[] {
  return listSide(side).filter((neighbor) => !isShown(neighbor)).map((neighbor) => neighbor.id);
}

function describeEye(neighbor: NeighborCard): string {
  if (isLocked(neighbor)) {
    return t('details.neighbors.locked', { name: neighbor.title });
  }

  return isShown(neighbor) ? t('details.neighbors.remove', { name: neighbor.title }) : t('details.neighbors.add', { name: neighbor.title });
}

function describeEyeIcon(neighbor: NeighborCard): UiIconName {
  return isShown(neighbor) ? 'eye' : 'eye-off';
}
</script>

<template>
  <div v-if="neighbors" class="neighbors">
    <section v-for="side in SIDES" :key="side" class="side" :class="side" :aria-label="t('details.neighbors.sideLabel', { side: SIDE_LABELS[side], count: listSide(side).length }, listSide(side).length)">
      <div class="side-head">
        <span class="side-label">{{ SIDE_LABELS[side] }} {{ listSide(side).length }}</span>
        <span v-if="listSide(side).length === 0" class="none">{{ t('details.neighbors.none') }}</span>
        <button v-if="canToggle && listHiddenIds(side).length >= 2" type="button" class="link" @click="addSideCards(side)">{{ t('details.neighbors.showAll') }}</button>
      </div>
      <ul v-if="listSide(side).length > 0">
        <li v-for="neighbor in listSide(side)" :key="neighbor.id" :class="{ off: !isShown(neighbor) }">
          <button
            v-if="canToggle"
            type="button"
            class="eye"
            :disabled="isLocked(neighbor)"
            :aria-pressed="isShown(neighbor)"
            :aria-label="describeEye(neighbor)"
            :title="describeEye(neighbor)"
            @click="toggleNeighbor(neighbor)"
          >
            <UiIcon :name="describeEyeIcon(neighbor)" :size="14" />
          </button>
          <span class="name" :title="neighbor.title">{{ neighbor.title }}</span>
          <span v-if="neighbor.relation" class="relation" :title="t('details.neighbors.relationTitle', { relation: neighbor.relation })">{{ neighbor.relation }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.relation {
  flex: none;
  padding: 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  color: var(--muted);
  font-size: var(--text-xs);
  line-height: 18px;
}

.neighbors {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.side-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}

.side-label {
  color: var(--accent);
  font-weight: 500;
}

.side.up .side-label {
  color: var(--upstream);
}

.none {
  color: var(--muted);
}

.link {
  margin-left: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

ul {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
}

.eye {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}

.eye:hover:not(:disabled) {
  background: var(--card-hover);
  color: var(--accent);
}

.eye:disabled {
  color: var(--disabled);
  cursor: default;
}

.name {
  overflow: hidden;
  min-width: 0;
  color: var(--text);
  font-family: var(--font-code);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

li.off .name {
  color: var(--muted);
}

li.off .eye {
  color: var(--muted);
}
</style>
