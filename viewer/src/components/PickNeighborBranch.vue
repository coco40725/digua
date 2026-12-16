<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { NeighborSide } from '../filter/focus-hidden';
import { formatNeighborGroupKey, type NeighborEntry, type NeighborGroup } from '../filter/neighbor-groups';
import type { NeighborCard } from '../view-data/card-neighbors';
import BreakableText from './BreakableText.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{
  scopeKey: string;
  side: NeighborSide;
  groups: readonly NeighborGroup[];
  cards: readonly NeighborEntry[];
  openGroups: ReadonlySet<string>;
  canToggle: boolean;
  canPickCard?: boolean;
  isShown: (cardId: string, side: NeighborSide) => boolean;
  isLocked: (cardId: string) => boolean;
  lockedTag?: string;
  lockedHint?: (name: string) => string;
}>();

const emit = defineEmits<{
  toggleGroup: [key: string];
  toggleGroupVisibility: [group: NeighborGroup, side: NeighborSide];
  toggleCard: [neighbor: NeighborCard, side: NeighborSide];
  pickCard: [neighbor: NeighborCard, side: NeighborSide];
}>();

const { t } = useI18n();

const formatGroupKey = (group: NeighborGroup) => formatNeighborGroupKey(props.scopeKey, props.side, group.key);
const isGroupOpen = (group: NeighborGroup) => props.openGroups.has(formatGroupKey(group));
const describeFoldIcon = (group: NeighborGroup): UiIconName => (isGroupOpen(group) ? 'chevron-down' : 'chevron-right');
const describeFoldLabel = (group: NeighborGroup) => t(isGroupOpen(group) ? 'details.neighbors.collapseGroup' : 'details.neighbors.expandGroup', { name: group.name });
const isEntryShown = (cardId: string) => props.isShown(cardId, props.side);
const countGroupShown = (group: NeighborGroup) => group.cardIds.filter(isEntryShown).length;
const isGroupOff = (group: NeighborGroup) => countGroupShown(group) === 0;
const isGroupLocked = (group: NeighborGroup) => group.cardIds.every(props.isLocked);
const describeGroupEyeIcon = (group: NeighborGroup): UiIconName => (countGroupShown(group) > 0 ? 'eye' : 'eye-off');
const describeEntryName = (entry: NeighborEntry) => (entry.path === undefined ? entry.card.title : `${entry.path}/${entry.card.title}`);
const describeGroupCount = (group: NeighborGroup) => {
  const shown = countGroupShown(group);

  return shown === group.count || !props.canToggle ? String(group.count) : `${shown}/${group.count}`;
};

function describeGroupEye(group: NeighborGroup): string {
  const hidden = group.count - countGroupShown(group);
  const key = hidden > 0 ? 'details.neighbors.showGroup' : 'details.neighbors.hideGroup';

  return t(key, { name: group.name, count: group.count });
}

function describeCardEye(entry: NeighborEntry): string {
  const name = describeEntryName(entry);

  if (props.isLocked(entry.card.id)) {
    return props.lockedHint ? props.lockedHint(name) : t('details.neighbors.locked', { name });
  }

  return t(isEntryShown(entry.card.id) ? 'details.neighbors.remove' : 'details.neighbors.add', { name });
}

const describeCardEyeIcon = (entry: NeighborEntry): UiIconName => (isEntryShown(entry.card.id) ? 'eye' : 'eye-off');
const describeOpenLabel = (entry: NeighborEntry) => t('details.neighbors.openCard', { name: describeEntryName(entry) });
const emitToggleGroup = (group: NeighborGroup) => emit('toggleGroup', formatGroupKey(group));
const emitToggleGroupVisibility = (group: NeighborGroup) => emit('toggleGroupVisibility', group, props.side);
const emitToggleCard = (entry: NeighborEntry) => emit('toggleCard', entry.card, props.side);
const emitPickCard = (entry: NeighborEntry) => emit('pickCard', entry.card, props.side);
const forwardToggleGroup = (key: string) => emit('toggleGroup', key);
const forwardToggleGroupVisibility = (group: NeighborGroup, side: NeighborSide) => emit('toggleGroupVisibility', group, side);
const forwardToggleCard = (neighbor: NeighborCard, side: NeighborSide) => emit('toggleCard', neighbor, side);
const forwardPickCard = (neighbor: NeighborCard, side: NeighborSide) => emit('pickCard', neighbor, side);
</script>

<template>
  <ul class="branch">
    <li v-for="group in groups" :key="group.key" class="group-item">
      <div class="group-head" :class="{ off: isGroupOff(group) }">
        <button
          v-if="canToggle"
          type="button"
          class="eye"
          :disabled="isGroupLocked(group)"
          :aria-pressed="!isGroupOff(group)"
          :aria-label="describeGroupEye(group)"
          :title="describeGroupEye(group)"
          @click="emitToggleGroupVisibility(group)"
        >
          <UiIcon :name="describeGroupEyeIcon(group)" :size="14" />
        </button>
        <button
          type="button"
          class="group-toggle"
          :aria-expanded="isGroupOpen(group)"
          :aria-label="describeFoldLabel(group)"
          @click="emitToggleGroup(group)"
        >
          <UiIcon :name="describeFoldIcon(group)" :size="12" />
          <BreakableText class="group-name" :text="group.name" />
          <span class="group-count">{{ describeGroupCount(group) }}</span>
        </button>
      </div>
      <div v-if="isGroupOpen(group)" class="group-children">
        <PickNeighborBranch
          :scope-key="scopeKey"
          :side="side"
          :groups="group.groups"
          :cards="group.cards"
          :open-groups="openGroups"
          :can-toggle="canToggle"
          :can-pick-card="canPickCard"
          :is-shown="isShown"
          :is-locked="isLocked"
          :locked-tag="lockedTag"
          :locked-hint="lockedHint"
          @toggle-group="forwardToggleGroup"
          @toggle-group-visibility="forwardToggleGroupVisibility"
          @toggle-card="forwardToggleCard"
          @pick-card="forwardPickCard"
        />
      </div>
    </li>
    <li v-for="entry in cards" :key="entry.card.id" class="leaf-item" :class="{ off: !isEntryShown(entry.card.id) }">
      <button
        v-if="canToggle"
        type="button"
        class="eye"
        :disabled="isLocked(entry.card.id)"
        :aria-pressed="isEntryShown(entry.card.id)"
        :aria-label="describeCardEye(entry)"
        :title="describeCardEye(entry)"
        @click="emitToggleCard(entry)"
      >
        <UiIcon :name="describeCardEyeIcon(entry)" :size="14" />
      </button>
      <button
        v-if="canPickCard"
        type="button"
        class="leaf-button"
        :title="describeOpenLabel(entry)"
        @click="emitPickCard(entry)"
      >
        <BreakableText v-if="entry.path" class="path" :text="`${entry.path}/`" /><BreakableText class="name" :text="entry.card.title" />
      </button>
      <span v-else class="leaf-text">
        <BreakableText v-if="entry.path" class="path" :text="`${entry.path}/`" /><BreakableText class="name" :text="entry.card.title" />
      </span>
      <span v-if="lockedTag && isLocked(entry.card.id)" class="picked-tag" :title="describeCardEye(entry)">{{ lockedTag }}</span>
      <span v-if="entry.card.relation" class="relation" :title="t('details.neighbors.relationTitle', { relation: entry.card.relation })">{{ entry.card.relation }}</span>
    </li>
  </ul>
</template>

<style scoped>
.branch {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.group-head,
.leaf-item {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
}

.group-toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 5px;
  min-width: 0;
  min-height: 26px;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.group-toggle:hover {
  background: var(--card-hover);
  color: var(--ink-strong);
}

.group-name {
  min-width: 0;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.group-count {
  flex: none;
  margin-left: auto;
  color: var(--muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.group-children {
  margin-left: 10px;
  padding-left: 8px;
  border-left: 1px solid var(--border);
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

.leaf-text,
.leaf-button {
  flex: 1;
  min-width: 0;
  font-family: var(--font-code);
  font-size: 12px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.leaf-button {
  padding: 2px 4px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.leaf-button:hover {
  background: var(--card-hover);
}

.path {
  color: var(--muted);
}

.name {
  color: var(--text);
}

.leaf-button:hover .name {
  color: var(--ink-strong);
}

.picked-tag {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  line-height: 17px;
}

.relation {
  flex: none;
  padding: 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  color: var(--muted);
  font-size: var(--text-xs);
  line-height: 18px;
}

.off .name,
.off .path,
.off .group-toggle,
.off .eye {
  color: var(--muted);
}
</style>
