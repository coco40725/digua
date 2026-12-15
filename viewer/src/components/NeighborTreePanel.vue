<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildNeighborTree, listGroupKeys, type NeighborGroup, type NeighborTree } from '../filter/neighbor-groups';
import type { CardNeighbors, NeighborCard } from '../view-data/card-neighbors';
import PickNeighborBranch from './PickNeighborBranch.vue';

type NeighborSide = keyof CardNeighbors;

const props = defineProps<{
  scopeKey: string;
  neighbors: CardNeighbors;
  pathsByCard: ReadonlyMap<string, string[]>;
  openGroups: ReadonlySet<string>;
  canToggle: boolean;
  canPickCard?: boolean;
  isShown: (cardId: string) => boolean;
  isLocked: (cardId: string) => boolean;
  lockedTag?: string;
  lockedHint?: (name: string) => string;
  upstreamNote?: string;
}>();

const emit = defineEmits<{
  toggleGroup: [key: string];
  expandGroups: [keys: readonly string[]];
  collapseGroups: [keys: readonly string[]];
  toggleCard: [neighbor: NeighborCard];
  pickCard: [neighbor: NeighborCard];
  showCards: [cardIds: readonly string[]];
  hideCards: [cardIds: readonly string[]];
}>();

const { t } = useI18n();
const SIDES: readonly NeighborSide[] = ['up', 'down'];
const SIDE_LABELS: Record<NeighborSide, string> = { up: t('details.neighbors.upstream'), down: t('details.neighbors.downstream') };

const trees = computed((): Record<NeighborSide, NeighborTree> => ({
  up: buildNeighborTree(props.neighbors.up, props.pathsByCard),
  down: buildNeighborTree(props.neighbors.down, props.pathsByCard),
}));

const listSide = (side: NeighborSide) => props.neighbors[side];
const listSideGroupKeys = (side: NeighborSide) => listGroupKeys(trees.value[side].groups, props.scopeKey, side);
const hasClosedGroup = (side: NeighborSide) => listSideGroupKeys(side).some((key) => !props.openGroups.has(key));
const hasOpenGroup = (side: NeighborSide) => listSideGroupKeys(side).some((key) => props.openGroups.has(key));
const listHiddenIds = (side: NeighborSide) => listSide(side).filter((neighbor) => !props.isShown(neighbor.id)).map((neighbor) => neighbor.id);
const listShownToggleableIds = (side: NeighborSide) => listSide(side).filter((neighbor) => props.isShown(neighbor.id) && !props.isLocked(neighbor.id)).map((neighbor) => neighbor.id);

function toggleGroupVisibility(group: NeighborGroup): void {
  const hidden = group.cardIds.filter((id) => !props.isShown(id));

  if (hidden.length > 0) {
    emit('showCards', hidden);
  } else {
    emit('hideCards', group.cardIds);
  }
}

const expandSideGroups = (side: NeighborSide) => emit('expandGroups', listSideGroupKeys(side));
const collapseSideGroups = (side: NeighborSide) => emit('collapseGroups', listSideGroupKeys(side));
const showSideCards = (side: NeighborSide) => emit('showCards', listHiddenIds(side));
const hideSideCards = (side: NeighborSide) => emit('hideCards', listShownToggleableIds(side));
const forwardToggleGroup = (key: string) => emit('toggleGroup', key);
const forwardToggleCard = (neighbor: NeighborCard) => emit('toggleCard', neighbor);
const forwardPickCard = (neighbor: NeighborCard) => emit('pickCard', neighbor);
</script>

<template>
  <div class="neighbors">
    <section v-for="side in SIDES" :key="side" class="side" :class="side" :aria-label="t('details.neighbors.sideLabel', { side: SIDE_LABELS[side], count: listSide(side).length }, listSide(side).length)">
      <div class="side-head">
        <span class="side-label">{{ SIDE_LABELS[side] }} {{ listSide(side).length }}</span>
        <span v-if="listSide(side).length === 0 && !(side === 'up' && upstreamNote)" class="none">{{ t('details.neighbors.none') }}</span>
        <span class="side-actions">
          <button v-if="hasClosedGroup(side)" type="button" class="link" @click="expandSideGroups(side)">{{ t('details.neighbors.expandAll') }}</button>
          <button v-if="hasOpenGroup(side)" type="button" class="link muted-link" @click="collapseSideGroups(side)">{{ t('details.neighbors.collapseAll') }}</button>
          <button v-if="canToggle && listHiddenIds(side).length >= 2" type="button" class="link" @click="showSideCards(side)">{{ t('details.neighbors.showAll') }}</button>
          <button v-if="canToggle && listShownToggleableIds(side).length >= 2" type="button" class="link muted-link" @click="hideSideCards(side)">{{ t('details.neighbors.hideAll') }}</button>
        </span>
      </div>
      <p v-if="side === 'up' && upstreamNote && listSide(side).length === 0" class="entry-note">{{ upstreamNote }}</p>
      <PickNeighborBranch
        v-if="listSide(side).length > 0"
        :scope-key="scopeKey"
        :side="side"
        :groups="trees[side].groups"
        :cards="trees[side].cards"
        :open-groups="openGroups"
        :can-toggle="canToggle"
        :can-pick-card="canPickCard"
        :is-shown="isShown"
        :is-locked="isLocked"
        :locked-tag="lockedTag"
        :locked-hint="lockedHint"
        @toggle-group="forwardToggleGroup"
        @toggle-group-visibility="toggleGroupVisibility"
        @toggle-card="forwardToggleCard"
        @pick-card="forwardPickCard"
      />
    </section>
  </div>
</template>

<style scoped>
.neighbors {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
}

.side-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  font-size: 12px;
}

.side-label {
  color: var(--accent);
  font-weight: 500;
}

.side.up .side-label {
  color: var(--upstream);
}

.entry-note {
  margin: 4px 0 0;
  color: var(--text);
  font-size: var(--text-xs);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.none {
  color: var(--muted);
}

.side-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}

.link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.muted-link {
  color: var(--muted);
}

.muted-link:hover {
  color: var(--ink);
}
</style>
