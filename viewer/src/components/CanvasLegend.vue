<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { listLegendGroups, type LegendView } from '../filter/legend-entries';
import LegendSample from './LegendSample.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ view: LegendView }>();
const state = useReviewContext();
const { t } = useI18n();
const groups = computed(() => listLegendGroups(props.view));
const toggleIcon = computed((): UiIconName => (state.layout.legendOpen.value ? 'chevron-down' : 'chevron-up'));

function toggleLegend(): void {
  state.layout.legendOpen.value = !state.layout.legendOpen.value;
}
</script>

<template>
  <div class="legend">
    <section v-if="state.layout.legendOpen.value" class="panel" :aria-label="t('canvas.legend.title')">
      <div v-for="group in groups" :key="group.title" class="group">
        <h3>{{ group.title }}</h3>
        <ul>
          <li v-for="entry in group.entries" :key="entry.mark">
            <LegendSample :mark="entry.mark" />
            {{ entry.label }}
          </li>
        </ul>
      </div>
      <template v-if="view === 'dependencies'">
        <p class="hint">{{ t('canvas.dependency.legend.hint') }}</p>
        <ul class="notes">
          <li>{{ t('canvas.dependency.legend.nestedCycles') }}</li>
          <li>{{ t('canvas.dependency.legend.cycleLinks') }}</li>
          <li>{{ t('canvas.dependency.legend.layer') }}</li>
          <li>{{ t('canvas.dependency.legend.shelf') }}</li>
          <li>{{ t('canvas.dependency.legend.skipped') }}</li>
          <li>{{ t('canvas.dependency.legend.edges') }}</li>
          <li>{{ t('canvas.dependency.matrix.hint') }}</li>
        </ul>
      </template>
      <template v-else-if="view === 'dependency-matrix'">
        <p class="hint">{{ t('canvas.dependency.legend.gridHint') }}</p>
        <p class="hint">{{ t('canvas.dependency.grid.hint') }}</p>
      </template>
      <p v-else-if="view === 'architecture'" class="hint">{{ t('canvas.legend.hintArchitecture') }}</p>
      <p v-else class="hint">{{ t('canvas.legend.hintReview') }}</p>
    </section>
    <button class="toggle" :aria-expanded="state.layout.legendOpen.value" @click="toggleLegend">
      {{ t('canvas.legend.title') }} <UiIcon :name="toggleIcon" :size="12" />
    </button>
  </div>
</template>

<style scoped src="./canvas-legend.css"></style>
