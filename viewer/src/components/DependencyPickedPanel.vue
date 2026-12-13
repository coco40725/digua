<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { mapNeighborPaths } from '../filter/neighbor-groups';
import DependencyPickItem from './DependencyPickItem.vue';

const state = useReviewContext();
const { t } = useI18n();

const level = computed(() => state.rawDependencyLevel.value);
const pathsByCard = computed(() => mapNeighborPaths(state.report));
const hiddenCount = computed(() => state.hiddenDependencyIds.value.size);
const openId = ref<string>();

const pickedUnits = computed(() => {
  const cards = level.value?.cards ?? [];
  const namesById = new Map(cards.map((card) => [card.unit.id, card.unit.name]));

  return [...state.dependencyPinnedIds.value.keys()].flatMap((id) => {
    const name = namesById.get(id);

    return name === undefined ? [] : [{ id, name }];
  });
});

watch(() => pickedUnits.value.map((entry) => entry.id), (keys, previous) => {
  const added = keys.find((key) => !(previous ?? []).includes(key));

  if (added !== undefined) {
    openId.value = added;
  } else if (openId.value === undefined || !keys.includes(openId.value)) {
    openId.value = keys.at(-1);
  }
}, { immediate: true });

function toggleOpen(unitId: string): void {
  openId.value = openId.value === unitId ? undefined : unitId;
}

function locateUnit(unitId: string): void {
  openId.value = unitId;
  state.showDependencyCard({ scope: state.dependencyScope.value, card: unitId });
}

function removeAllPicks(): void {
  state.removeAllDependencyUnits();
  state.dependencyCard.value = undefined;
}
</script>

<template>
  <section v-if="pickedUnits.length > 0" class="picked-panel" :aria-label="t('details.neighbors.selectedUnit')">
    <div class="picked-head">
      <h3 class="picked-title">{{ t('details.neighbors.selectedUnit') }}</h3>
      <button type="button" class="clear-link" :title="t('details.neighbors.clearSelection')" @click="removeAllPicks">
        {{ t('details.picked.clear') }}
      </button>
    </div>
    <button v-if="hiddenCount > 0" type="button" class="restore-hidden" @click="state.removeAllHiddenDependencyIds">
      {{ t('details.neighbors.restoreHidden', { count: hiddenCount }) }}
    </button>
    <ul class="picks">
      <DependencyPickItem
        v-for="(entry, index) in pickedUnits"
        :key="entry.id"
        :unit-id="entry.id"
        :name="entry.name"
        :number="index + 1"
        :open="openId === entry.id"
        :paths-by-card="pathsByCard"
        @toggle="toggleOpen(entry.id)"
        @locate="locateUnit(entry.id)"
      />
    </ul>
  </section>
</template>

<style scoped>
.picked-panel {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-3);
  background: var(--surface);
  scrollbar-color: var(--border-strong) transparent;
  scrollbar-width: thin;
}

.picked-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--border);
}

.picked-title {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
}

.clear-link {
  border: 0;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.clear-link:hover {
  text-decoration: underline;
}

.restore-hidden {
  margin-top: var(--space-2);
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card);
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.restore-hidden:hover {
  background: var(--card-hover);
}

.picks {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: var(--space-2) 0 0;
  padding: 0;
  list-style: none;
}
</style>
