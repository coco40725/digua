<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, nextTick, ref, watch } from 'vue';
import {
  filterExplorerLayers,
  type DependencyExplorer,
  type ExplorerFilter,
  type ExplorerLayer,
  type ExplorerUnit,
} from '../layout/dependency-explorer';
import { useReviewContext } from '../composables/useReviewState';
import DependencyPickedPanel from './DependencyPickedPanel.vue';
import MatrixRowName from './MatrixRowName.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

interface FilterChip {
  key: ExplorerFilter;
  label: string;
  count: number;
  problem?: boolean;
}

const props = defineProps<{ explorer: DependencyExplorer; focusId?: string; selectedIds: ReadonlySet<string> }>();
const emit = defineEmits<{ pick: [unitId: string] }>();
const state = useReviewContext();
const { t } = useI18n();

function createDefaultCollapsed(explorer: DependencyExplorer): ReadonlySet<string> {
  const hasRanked = explorer.layers.some((layer) => layer.kind !== 'isolated');

  return hasRanked ? new Set(['isolated']) : new Set();
}

const scroller = ref<HTMLElement>();
const activeFilter = ref<ExplorerFilter>('all');
const queryText = ref('');
const collapsedLayers = ref<ReadonlySet<string>>(createDefaultCollapsed(props.explorer));
const activePane = ref<'list' | 'picked'>('list');
const pinnedCount = computed(() => [...state.dependencyPinnedIds.value.keys()].filter((id) => props.explorer.unitsById.has(id)).length);
const hasPinned = computed(() => pinnedCount.value > 0);
const showPicked = computed(() => hasPinned.value && activePane.value === 'picked');
const hiddenCount = computed(() => state.hiddenDependencyIds.value.size);

watch(hasPinned, (pinned) => {
  if (!pinned) activePane.value = 'list';
});

watch(() => props.explorer, (nextExplorer) => {
  activeFilter.value = 'all';
  queryText.value = '';
  collapsedLayers.value = createDefaultCollapsed(nextExplorer);
  activePane.value = 'list';
});

watch(() => props.focusId, async (unitId) => {
  if (unitId === undefined) return;

  const owner = props.explorer.layers.find((layer) => layer.units.some((unit) => unit.id === unitId));

  if (owner !== undefined && collapsedLayers.value.has(owner.key)) {
    const next = new Set(collapsedLayers.value);

    next.delete(owner.key);
    collapsedLayers.value = next;
  }

  await nextTick();
  scroller.value?.querySelector<HTMLElement>(`[data-unit-id="${CSS.escape(unitId)}"]`)?.scrollIntoView({ block: 'nearest' });
});

const visibleLayers = computed(() => filterExplorerLayers(props.explorer, activeFilter.value, queryText.value));

const filterChips = computed<FilterChip[]>(() => {
  const chips: FilterChip[] = [{ key: 'all', label: t('canvas.dependency.explorer.filterAll'), count: props.explorer.units.length }];

  if (props.explorer.cycleUnitCount > 0) {
    chips.push({ key: 'cycle', label: t('canvas.dependency.explorer.filterCycle'), count: props.explorer.cycleUnitCount, problem: true });
  }

  if (props.explorer.violationUnitCount > 0) {
    chips.push({ key: 'violation', label: t('canvas.dependency.explorer.filterViolation'), count: props.explorer.violationUnitCount, problem: true });
  }

  if (props.explorer.entryCount > 0) {
    chips.push({ key: 'entry', label: t('canvas.dependency.explorer.filterEntry'), count: props.explorer.entryCount });
  }

  if (props.explorer.leafCount > 0) {
    chips.push({ key: 'leaf', label: t('canvas.dependency.explorer.filterLeaf'), count: props.explorer.leafCount });
  }

  return chips;
});

function selectFilter(filter: ExplorerFilter): void {
  activeFilter.value = filter;
}

function showListPane(): void {
  activePane.value = 'list';
}

function showPickedPane(): void {
  activePane.value = 'picked';
}

function selectUnit(unitId: string): void {
  emit('pick', unitId);
}

function toggleLayer(layerKey: string): void {
  const next = new Set(collapsedLayers.value);

  if (!next.delete(layerKey)) next.add(layerKey);
  collapsedLayers.value = next;
}

function isLayerCollapsed(layerKey: string): boolean {
  return queryText.value.trim() === '' && collapsedLayers.value.has(layerKey);
}

function listVisibleUnits(layer: ExplorerLayer): readonly ExplorerUnit[] {
  return isLayerCollapsed(layer.key) ? [] : layer.units;
}

function describeLayerIcon(layerKey: string): UiIconName {
  return isLayerCollapsed(layerKey) ? 'chevron-right' : 'chevron-down';
}

function describeLayerTitle(layer: ExplorerLayer): string {
  if (layer.kind === 'isolated') return t('canvas.dependency.explorer.isolatedGroup');
  if (layer.kind === 'top') return t('canvas.dependency.explorer.rankTop');
  if (layer.kind === 'bottom') return t('canvas.dependency.explorer.rankBottom');

  return t('canvas.dependency.explorer.rankMiddle', { number: layer.step ?? 1 });
}

function describeCurrentState(unitId: string): 'true' | undefined {
  return props.focusId === unitId ? 'true' : undefined;
}

function describeUnitClasses(unit: ExplorerUnit): Record<string, boolean> {
  return {
    active: props.focusId === unit.id || state.dependencyPinnedIds.value.has(unit.id),
    cycled: unit.hasCycle,
    selected: props.selectedIds.has(`class:${unit.id}`),
  };
}
</script>

<template>
  <div class="explorer-sidebar" :aria-label="t('canvas.dependency.explorer.indexRegion')">
    <div v-if="hasPinned" class="sidebar-switch" role="group" :aria-label="t('details.neighbors.viewSwitch')">
      <button type="button" :class="{ active: !showPicked }" :aria-pressed="!showPicked" @click="showListPane">
        {{ t('details.neighbors.levelTab') }} <span class="switch-count">{{ explorer.units.length }}</span>
      </button>
      <button type="button" :class="{ active: showPicked }" :aria-pressed="showPicked" @click="showPickedPane">
        {{ t('details.neighbors.pickedTab') }} <span class="switch-count">{{ pinnedCount }}</span>
      </button>
    </div>
    <DependencyPickedPanel v-if="showPicked" />
    <div v-if="!showPicked && hiddenCount > 0" class="hidden-banner">
      <button type="button" class="restore-link" @click="state.removeAllHiddenDependencyIds">
        {{ t('details.neighbors.restoreHidden', { count: hiddenCount }) }}
      </button>
    </div>
    <div v-if="!showPicked" class="sidebar-controls">
      <input
        v-model="queryText"
        type="search"
        class="sidebar-search"
        :placeholder="t('canvas.dependency.explorer.searchPlaceholder')"
        :aria-label="t('canvas.dependency.explorer.searchPlaceholder')"
      />
      <div class="filter-chips" role="group" :aria-label="t('canvas.dependency.explorer.filterLabel')">
        <button
          v-for="chip in filterChips"
          :key="chip.key"
          type="button"
          class="filter-chip"
          :class="{ active: activeFilter === chip.key, problem: chip.problem === true }"
          :aria-pressed="activeFilter === chip.key"
          @click="selectFilter(chip.key)"
        >{{ chip.label }} <span class="chip-count">{{ chip.count }}</span></button>
      </div>
      <p class="order-hint">{{ t('canvas.dependency.explorer.orderHint') }}</p>
    </div>
    <div v-if="!showPicked" ref="scroller" class="layer-scroll">
      <p v-if="visibleLayers.length === 0" class="empty-note">{{ t('canvas.dependency.explorer.noMatches') }}</p>
      <section v-for="layer in visibleLayers" :key="layer.key" class="layer-group" :class="{ collapsed: isLayerCollapsed(layer.key) }">
        <button type="button" class="layer-toggle" :aria-expanded="!isLayerCollapsed(layer.key)" @click="toggleLayer(layer.key)">
          <UiIcon :name="describeLayerIcon(layer.key)" :size="12" />
          <span class="layer-title">{{ describeLayerTitle(layer) }}</span>
          <span class="layer-count">{{ layer.units.length }}</span>
        </button>
        <button
          v-for="unit in listVisibleUnits(layer)"
          :key="unit.id"
          type="button"
          class="unit-row"
          :class="describeUnitClasses(unit)"
          :data-unit-id="unit.id"
          :aria-current="describeCurrentState(unit.id)"
          :title="unit.card.unit.name"
          @click="selectUnit(unit.id)"
        >
          <MatrixRowName class="row-name" :name="unit.shortName" />
          <span v-if="unit.hasCycle" class="cycle-dot" :title="t('canvas.dependency.explorer.badgeCycle')" />
          <span class="count-pair" aria-hidden="true"><UiIcon name="arrow-up" :size="10" />{{ unit.inCount }}</span>
          <span class="count-pair" aria-hidden="true"><UiIcon name="arrow-down" :size="10" />{{ unit.outCount }}</span>
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped src="./dependency-explorer.css"></style>
