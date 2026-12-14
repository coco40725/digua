<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import { buildCycleRoute } from '../view-data/cycle-route';
import { selectDetailLevel } from '../view-data/dependency-edge-details';
import ChecksCycleSites from './ChecksCycleSites.vue';
import CycleRouteSummary from './CycleRouteSummary.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ finding: GuardFinding }>();
const emit = defineEmits<{ locate: [finding: GuardFinding]; inspect: [finding: GuardFinding] }>();
const { t } = useI18n();
const state = useReviewContext();
const sitesOpen = ref(false);

const cycleIndex = computed(() => (props.finding.checkId === 'cycles' ? props.finding.cycleIndex : undefined));
const cycleRoute = computed(() => {
  const index = cycleIndex.value;

  return index === undefined ? undefined : buildCycleRoute(state.report, selectDetailLevel(state.report, props.finding.scope), props.finding.scope ?? null, index);
});
const reasonText = computed(() => {
  const scopePath = cycleRoute.value?.scopePath ?? '';

  return scopePath === '' ? props.finding.reason : t('guards.reason.cycleInScope', { scope: `${scopePath}/` });
});
const sitesLabel = computed(() => t(sitesOpen.value ? 'guards.detail.hideSites' : 'guards.detail.showSites'));
const sitesIcon = computed<UiIconName>(() => (sitesOpen.value ? 'chevron-down' : 'chevron-right'));

function toggleSites(): void {
  sitesOpen.value = !sitesOpen.value;
}

function emitInspect(): void {
  emit('inspect', props.finding);
}

function emitLocate(): void {
  emit('locate', props.finding);
}
</script>

<template>
  <li class="finding-item">
    <div class="finding-row" :class="{ stacked: cycleRoute }">
      <div class="finding-text">
        <CycleRouteSummary v-if="cycleRoute" :route="cycleRoute" />
        <span v-else class="finding-title">{{ finding.title }}</span>
        <span class="finding-reason" :class="finding.severity">{{ reasonText }}</span>
        <span v-if="finding.detail && !cycleRoute" class="finding-detail code">{{ finding.detail }}</span>
        <span v-if="finding.breakReferences !== undefined" class="finding-break">{{ t('guards.detail.breakReferences', { count: finding.breakReferences }) }}</span>
      </div>
      <div class="row-actions">
        <button v-if="cycleIndex !== undefined" type="button" class="row-action" :aria-expanded="sitesOpen" @click="toggleSites">
          <UiIcon :name="sitesIcon" :size="12" />{{ sitesLabel }}
        </button>
        <button v-if="finding.classKey" type="button" class="row-action" @click="emitInspect">{{ t('guards.detail.inspectClass') }}</button>
        <button v-if="finding.unitId" type="button" class="row-action primary" @click="emitLocate">{{ t('guards.detail.locateOnMap') }}<UiIcon name="arrow-right" :size="12" /></button>
      </div>
    </div>
    <ChecksCycleSites v-if="cycleIndex !== undefined && sitesOpen" :finding="finding" :cycle-index="cycleIndex" />
  </li>
</template>

<style scoped src="./checks-pane.css"></style>
