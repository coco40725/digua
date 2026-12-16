<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { locateTraceStart } from '../filter/edge-trace';
import { formatHiddenKey, type NeighborSide } from '../filter/focus-hidden';
import { mapNeighborPaths } from '../filter/neighbor-groups';
import type { NeighborCard } from '../view-data/card-neighbors';
import { describeEntryOrigin } from '../view-data/entry-origin';
import NeighborTreePanel from './NeighborTreePanel.vue';

const props = defineProps<{ targetId: string }>();
const state = useReviewContext();
const { t } = useI18n();

const isFocus = computed(() => state.mode.value === 'architecture');
const sourceCanvas = computed(() => (isFocus.value ? state.focusCanvas.value : state.canvas.value));
const cards = computed(() => sourceCanvas.value?.cards ?? []);
const shownIds = computed(() => new Set(cards.value.map((card) => card.id)));
const cardId = computed(() => locateTraceStart(cards.value, props.targetId)?.cardId);
const neighbors = computed(() => (cardId.value === undefined ? undefined : sourceCanvas.value?.neighbors?.get(cardId.value)));
const canToggle = computed(() => (isFocus.value ? !state.isRouteView.value && !state.isMechanismView.value : state.mode.value === 'review' && state.layout.changesOnly.value));
const pathsByCard = computed(() => mapNeighborPaths(state.report));
const reviewOpenGroups = ref<ReadonlySet<string>>(new Set());
const openGroups = computed(() => (isFocus.value ? state.expandedFocusGroups.value : reviewOpenGroups.value));
const lockedFocusIds = computed(() => {
  const starts = state.traceStarts.value;

  return new Set(cards.value.filter((card) => starts.has(card.id) || card.members.some((row) => starts.has(row.id))).map((card) => card.id));
});
const upstreamNote = computed(() => {
  const [classPart, member] = props.targetId.replace(/^class:/, '').split('#');

  return classPart === undefined ? undefined : describeEntryOrigin(state.report, classPart, member);
});
const lockedTag = computed(() => (isFocus.value ? t('details.neighbors.pickedTag') : undefined));

function describeLockedCard(name: string): string {
  return t(isFocus.value ? 'details.neighbors.pickedLocked' : 'details.neighbors.locked', { name });
}

function isCardLocked(neighborId: string): boolean {
  if (isFocus.value) {
    return lockedFocusIds.value.has(neighborId);
  }

  return shownIds.value.has(neighborId) && !state.cardPins.value.has(neighborId);
}

function isCardShown(neighborId: string, side: NeighborSide): boolean {
  if (isFocus.value) {
    return lockedFocusIds.value.has(neighborId) || !state.hiddenFocusCards.value.has(formatHiddenKey(side, neighborId));
  }

  return shownIds.value.has(neighborId);
}

function toggleNeighbor(neighbor: NeighborCard, side: NeighborSide): void {
  if (isFocus.value) {
    state.toggleFocusCard(formatHiddenKey(side, neighbor.id));
  } else {
    state.toggleCardPin(neighbor.id, props.targetId);
  }
}

function showCards(cardIds: readonly string[], side: NeighborSide): void {
  if (isFocus.value) {
    state.removeHiddenFocusCards(cardIds.map((id) => formatHiddenKey(side, id)));
  } else {
    state.addCardPins(cardIds, props.targetId);
  }
}

function hideCards(cardIds: readonly string[], side: NeighborSide): void {
  const toggleable = cardIds.filter((id) => !isCardLocked(id));

  if (isFocus.value) {
    state.addHiddenFocusCards(toggleable.map((id) => formatHiddenKey(side, id)));
  } else {
    state.removeCardPinIds(toggleable);
  }
}

function toggleGroup(key: string): void {
  if (isFocus.value) {
    state.toggleFocusGroup(key);

    return;
  }

  const next = new Set(reviewOpenGroups.value);

  if (!next.delete(key)) {
    next.add(key);
  }

  reviewOpenGroups.value = next;
}

function expandGroups(keys: readonly string[]): void {
  if (isFocus.value) {
    state.expandFocusGroups(keys);
  } else {
    reviewOpenGroups.value = new Set([...reviewOpenGroups.value, ...keys]);
  }
}

function collapseGroups(keys: readonly string[]): void {
  if (isFocus.value) {
    state.collapseFocusGroups(keys);
  } else {
    const removed = new Set(keys);

    reviewOpenGroups.value = new Set([...reviewOpenGroups.value].filter((key) => !removed.has(key)));
  }
}

function locateNeighbor(neighbor: NeighborCard, side: NeighborSide): void {
  if (!isCardShown(neighbor.id, side)) {
    showCards([neighbor.id], side);
  }

  state.showReviewCard(neighbor.id);
}
</script>

<template>
  <NeighborTreePanel
    v-if="neighbors && cardId"
    :scope-key="cardId"
    :neighbors="neighbors"
    :paths-by-card="pathsByCard"
    :open-groups="openGroups"
    :can-toggle="canToggle"
    :can-pick-card="true"
    :is-shown="isCardShown"
    :is-locked="isCardLocked"
    :locked-tag="lockedTag"
    :locked-hint="describeLockedCard"
    :upstream-note="upstreamNote"
    @toggle-group="toggleGroup"
    @expand-groups="expandGroups"
    @collapse-groups="collapseGroups"
    @toggle-card="toggleNeighbor"
    @pick-card="locateNeighbor"
    @show-cards="showCards"
    @hide-cards="hideCards"
  />
</template>
