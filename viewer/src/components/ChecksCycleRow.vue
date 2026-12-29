<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import { describeScope } from '../filter/finding-groups';
import { buildCycleRoute } from '../view-data/cycle-route';
import { selectDetailLevel } from '../view-data/dependency-edge-details';
import ChecksCycleSites from './ChecksCycleSites.vue';
import CycleRouteSummary from './CycleRouteSummary.vue';

const props = defineProps<{ finding: GuardFinding }>();
const { t } = useI18n();
const state = useReviewContext();
const sitesOpen = ref(false);
const cycleIndex = computed(() => props.finding.cycleIndex ?? 0);
const route = computed(() => buildCycleRoute(state.report, selectDetailLevel(state.report, props.finding.scope), props.finding.scope ?? null, cycleIndex.value));
const scopeName = computed(() => describeScope(props.finding) || t('guards.cycles.rootScope'));
const breaks = computed(() => props.finding.breakReferences ?? t('guards.cycles.unknown'));
const sitesLabel = computed(() => t(sitesOpen.value ? 'guards.cycles.hideSites' : 'guards.cycles.showSites'));

function toggleSites(): void {
  sitesOpen.value = !sitesOpen.value;
}

function openMap(): void {
  state.locateGuardFinding(props.finding);
}
</script>

<template>
  <tbody>
    <tr :class="{ expanded: sitesOpen }">
      <td>
        <CycleRouteSummary v-if="route" :route="route" />
        <span v-else class="row-title">{{ finding.title }}</span>
        <span class="row-path code">{{ scopeName }}</span>
      </td>
      <td class="narrow" :data-label="t('guards.cycles.breaks')">{{ breaks }}</td>
      <td class="narrow">
        <div class="row-actions">
          <button type="button" class="row-action" :aria-expanded="sitesOpen" @click="toggleSites">{{ sitesLabel }}</button>
          <button type="button" class="row-action" @click="openMap">{{ t('guards.list.openMap') }}</button>
        </div>
      </td>
    </tr>
    <tr v-if="sitesOpen">
      <td colspan="3"><ChecksCycleSites :finding="finding" :cycle-index="cycleIndex" /></td>
    </tr>
  </tbody>
</template>

<style scoped src="./checks-pane.css"></style>
