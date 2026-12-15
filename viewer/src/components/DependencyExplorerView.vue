<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, nextTick, ref, watch } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { BoundaryItem } from '../filter/dependency-boundary';
import { EXPLORER_UNIT_THRESHOLD, type DependencyLevelView } from '../filter/dependency-level';
import type { TraceDirection } from '../filter/edge-trace';
import {
  buildDependencyExplorer,
  buildExplorerFocus,
  type ExplorerFocus,
  type ExplorerRelation,
} from '../layout/dependency-explorer';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { isDefaultExplorer } from '../place/place';
import { formatCycleSelectionId, formatEdgeSelectionId } from '../view-data/dependency-edge-details';
import DependencyExplorerCycles from './DependencyExplorerCycles.vue';
import DependencyExplorerStage from './DependencyExplorerStage.vue';

const props = defineProps<{ level: DependencyLevelView; selectedIds: ReadonlySet<string>; locatedId?: string; locateTick: number }>();
const emit = defineEmits<{ focusUnit: [unitId: string]; openUnit: [unit: DependencyUnit]; openBoundary: [item: BoundaryItem] }>();
const { t } = useI18n();
const state = useReviewContext();
const stagesBox = ref<HTMLElement>();

const explorer = computed(() => state.dependencyExplorer.value ?? buildDependencyExplorer(props.level));
const isAutoExplorer = computed(() => isDefaultExplorer(state.place.place.value.architecture, state.place.rules));
const autoNote = computed(() => t('canvas.dependency.explorer.autoNote', { count: explorer.value.units.length, threshold: EXPLORER_UNIT_THRESHOLD }));

function showGraph(): void {
  state.dependencyLayout.value = 'graph';
}

const focusEntries = computed<{ focus: ExplorerFocus; direction: TraceDirection }[]>(() => {
  const pinnedEntries = [...state.dependencyPinnedIds.value.entries()]
    .filter(([unitId]) => explorer.value.unitsById.has(unitId))
    .flatMap(([unitId, direction]) => {
      const focus = buildExplorerFocus(explorer.value, props.level, unitId);

      return focus === undefined ? [] : [{ focus, direction }];
    });

  if (pinnedEntries.length > 0) {
    return pinnedEntries;
  }

  if (props.locatedId !== undefined && explorer.value.unitsById.has(props.locatedId)) {
    const fallback = buildExplorerFocus(explorer.value, props.level, props.locatedId);

    return fallback === undefined ? [] : [{ focus: fallback, direction: 'both' }];
  }

  return [];
});

const primaryFocusId = computed(() => {
  if (props.locatedId !== undefined && focusEntries.value.some((entry) => entry.focus.unit.id === props.locatedId)) {
    return props.locatedId;
  }

  return focusEntries.value[0]?.focus.unit.id;
});

watch(() => [props.locatedId, props.locateTick] as const, async ([targetId]) => {
  if (targetId === undefined) return;

  await nextTick();
  stagesBox.value?.querySelector<HTMLElement>(`[data-stage-unit="${CSS.escape(targetId)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}, { flush: 'post' });

function selectFocus(unitId: string): void {
  emit('focusUnit', unitId);
}

function removeFocus(unitId: string): void {
  state.removeDependencyUnit(unitId);

  if (state.dependencyCard.value === unitId) {
    state.dependencyCard.value = state.dependencyPinnedId.value;
  }
}

function describeEdgeKinds(edge: DependencyEdge): string {
  return Object.entries(edge.kinds ?? {})
    .sort(([, one], [, other]) => other - one)
    .map(([kind, count]) => t(`canvas.dependency.kind.${kind}`, { count }))
    .join(t('canvas.listSeparator'));
}

function inspectRelation(relation: ExplorerRelation): void {
  state.select({ kind: 'dependency', id: formatEdgeSelectionId(relation.edge.from, relation.edge.to) });
}

function inspectCycle(cycleIndex: number, focusUnitId?: string): void {
  state.select({ kind: 'dependency', id: formatCycleSelectionId(cycleIndex, focusUnitId) });
}

function showClassDetails(unitId: string): void {
  state.select({ kind: 'class', id: unitId });
}

function openFocusUnit(unit: DependencyUnit): void {
  emit('openUnit', unit);
}

function openRelationTarget(relation: ExplorerRelation): void {
  if (relation.item !== undefined) {
    emit('openBoundary', relation.item);
  } else if (relation.unit !== undefined) {
    emit('openUnit', relation.unit);
  }
}
</script>

<template>
  <div class="explorer-view">
    <div v-if="isAutoExplorer" class="explorer-auto-note" role="status" aria-live="polite">
      <span>{{ autoNote }}</span>
      <button type="button" class="auto-note-action" @click="showGraph">{{ t('canvas.dependency.explorer.showGraph') }}</button>
    </div>
    <DependencyExplorerCycles :cycles="explorer.cycles" :focus-id="primaryFocusId" @pick="selectFocus" @inspect="inspectCycle" />
    <div v-if="focusEntries.length > 0" ref="stagesBox" class="explorer-stages">
      <div v-for="entry in focusEntries" :key="entry.focus.unit.id" class="explorer-stage-wrap" :data-stage-unit="entry.focus.unit.id">
        <DependencyExplorerStage
          :focus="entry.focus"
          :direction="entry.direction"
          :prefix="explorer.prefix"
          :selected="selectedIds.has(`class:${entry.focus.unit.id}`)"
          :located-id="locatedId"
          :locate-tick="locateTick"
          :describe-kinds="describeEdgeKinds"
          @pick="selectFocus"
          @remove="removeFocus(entry.focus.unit.id)"
          @open-focus="openFocusUnit(entry.focus.unit.card.unit)"
          @details="showClassDetails(entry.focus.unit.id)"
          @open-relation="openRelationTarget"
          @inspect="inspectRelation"
          @inspect-cycle="inspectCycle"
        />
      </div>
    </div>
    <p v-else class="explorer-empty">{{ t('canvas.dependency.explorer.pickPrompt') }}</p>
  </div>
</template>

<style scoped src="./dependency-explorer.css"></style>
