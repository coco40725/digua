<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import { buildDependencyDetails, formatCycleSelectionId, selectDetailLevel } from '../view-data/dependency-edge-details';
import DependencyCycleLegs from './DependencyCycleLegs.vue';

const props = defineProps<{ finding: GuardFinding; cycleIndex: number }>();
const state = useReviewContext();
const OPEN_ALL_LIMIT = 3;

const level = computed(() => selectDetailLevel(state.report, props.finding.scope));

const edges = computed(() => buildDependencyDetails(state.report, level.value, formatCycleSelectionId(props.cycleIndex))?.cycleEdges ?? []);
</script>

<template>
  <div class="cycle-sites">
    <DependencyCycleLegs :edges="edges" :reset-key="finding.id" :open-all-first="edges.length <= OPEN_ALL_LIMIT" />
  </div>
</template>

<style scoped>
.cycle-sites {
  padding: var(--space-2) var(--space-3) var(--space-1);
  border-top: 1px solid var(--border);
}
</style>
