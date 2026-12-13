<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { collectDependencyNeighbors } from '../filter/dependency-selection';
import { TRACE_DIRECTIONS, TRACE_HINTS, TRACE_LABELS } from '../filter/edge-trace';
import type { NeighborCard } from '../view-data/card-neighbors';
import BreakableText from './BreakableText.vue';
import IconButton from './IconButton.vue';
import NeighborTreePanel from './NeighborTreePanel.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{
  unitId: string;
  name: string;
  number: number;
  open: boolean;
  pathsByCard: ReadonlyMap<string, string[]>;
}>();
const emit = defineEmits<{ toggle: []; locate: [] }>();
const state = useReviewContext();
const { t } = useI18n();

const level = computed(() => state.rawDependencyLevel.value);
const direction = computed(() => state.dependencyPinnedIds.value.get(props.unitId) ?? 'both');
const neighbors = computed(() => (level.value === undefined ? undefined : collectDependencyNeighbors(level.value, props.unitId)));
const canSoloPick = computed(() => state.dependencyPinnedIds.value.size > 1);
const foldLabel = computed(() => (props.open ? t('details.pick.collapseLabel', { name: props.name }) : t('details.pick.expandLabel', { name: props.name })));
const foldTitle = computed(() => (props.open ? t('details.pick.collapseTitle') : t('details.pick.expandTitle')));
const foldIcon = computed((): UiIconName => (props.open ? 'chevron-down' : 'chevron-right'));

const isCardShown = (id: string) => !state.hiddenDependencyIds.value.has(id);
const isCardLocked = (id: string) => state.dependencyPinnedIds.value.has(id);
const toggleNeighbor = (neighbor: NeighborCard) => state.toggleHiddenDependencyId(neighbor.id);

function openNeighbor(neighbor: NeighborCard): void {
  if (level.value === undefined) return;

  state.showDependencyIds([neighbor.id]);
  state.showDependencyCard({ scope: state.dependencyScope.value, card: neighbor.id });
}

function emitLocate(): void {
  emit('locate');
}

function emitToggle(): void {
  emit('toggle');
}

function removePick(): void {
  state.removeDependencyUnit(props.unitId);
}

function selectOnlyPick(): void {
  state.selectDependencyUnit(props.unitId);
  state.showDependencyCard({ scope: state.dependencyScope.value, card: props.unitId });
}
</script>

<template>
  <li class="pick" :class="{ open }">
    <div class="pick-head">
      <span class="pick-number" aria-hidden="true">{{ number }}</span>
      <button type="button" class="pick-name" :title="t('details.pick.locateTitle', { name })" :aria-label="t('details.pick.locateLabel', { number, name })" @click="emitLocate">
        <BreakableText class="main" :text="name" />
      </button>
      <span v-if="direction !== 'both'" class="direction" :class="direction">{{ TRACE_LABELS[direction] }}</span>
      <button type="button" class="fold" :aria-expanded="open" :aria-label="foldLabel" :title="foldTitle" @click="emitToggle">
        <UiIcon :name="foldIcon" :size="12" />
      </button>
      <IconButton class="remove" icon="close" :label="t('details.pick.removeLabel', { name })" :title="t('details.pick.removeTitle')" @click="removePick" />
    </div>
    <template v-if="open && neighbors">
      <div class="segmented" role="group" :aria-label="t('details.pick.directionsLabel', { name })">
        <button
          v-for="option in TRACE_DIRECTIONS"
          :key="option"
          type="button"
          :class="[option, { active: direction === option }]"
          :aria-pressed="direction === option"
          :title="TRACE_HINTS[option]"
          @click="state.applyDependencyDirection(unitId, option)"
        >
          {{ TRACE_LABELS[option] }}
        </button>
      </div>
      <div class="hint-row">
        <p class="direction-hint">{{ TRACE_HINTS[direction] }}</p>
        <button v-if="canSoloPick" type="button" class="only-pick" @click="selectOnlyPick">{{ t('details.pick.onlyThis') }}</button>
      </div>
      <NeighborTreePanel
        :scope-key="unitId"
        :neighbors="neighbors"
        :paths-by-card="pathsByCard"
        :open-groups="state.expandedDependencyGroups.value"
        :can-toggle="true"
        :can-pick-card="true"
        :is-shown="isCardShown"
        :is-locked="isCardLocked"
        @toggle-group="state.toggleDependencyGroup"
        @expand-groups="state.expandDependencyGroups"
        @collapse-groups="state.collapseDependencyGroups"
        @toggle-card="toggleNeighbor"
        @pick-card="openNeighbor"
        @show-cards="state.showDependencyIds"
        @hide-cards="state.hideDependencyIds"
      />
    </template>
  </li>
</template>

<style scoped>
.pick {
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
}

.pick.open {
  padding-bottom: 8px;
  border-color: var(--border);
  background: var(--card);
}

.pick-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
}

.pick-number {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 9px;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 11px;
  font-weight: 700;
}

.pick-name {
  display: flex;
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.main {
  min-width: 0;
  color: var(--ink);
  font-family: var(--font-code);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.direction {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 11px;
}

.direction.down {
  color: var(--accent);
}

.direction.up {
  color: var(--upstream);
}

.fold,
.remove {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.fold:hover,
.remove:hover {
  background: var(--card-hover);
  color: var(--ink);
}

.segmented {
  display: flex;
  margin-top: 6px;
  padding: 2px;
  border-radius: 6px;
  background: var(--subtle);
}

.segmented button {
  flex: 1;
  height: 26px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
}

.segmented button.active {
  background: var(--surface);
  color: var(--accent);
  font-weight: 600;
  box-shadow: 0 1px 2px var(--shadow);
}

.segmented button.up.active {
  color: var(--upstream);
}

.hint-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin-top: 6px;
  padding: 0 2px;
}

.direction-hint {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.only-pick {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.only-pick:hover {
  text-decoration: underline;
}
</style>
