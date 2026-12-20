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
      <p v-if="view === 'dependency-explorer'" class="hint">{{ t('canvas.dependency.legend.explorerHint') }}</p>
      <p v-else-if="view === 'schema'" class="hint">{{ t('canvas.legend.hintSchema') }}</p>
      <p v-else-if="view === 'architecture'" class="hint">{{ t('canvas.legend.hintArchitecture') }}</p>
      <p v-else-if="view !== 'dependencies'" class="hint">{{ t('canvas.legend.hintReview') }}</p>
    </section>
    <button class="toggle" :aria-expanded="state.layout.legendOpen.value" @click="toggleLegend">
      {{ t('canvas.legend.title') }} <UiIcon :name="toggleIcon" :size="12" />
    </button>
  </div>
</template>

<style scoped src="./canvas-legend.css"></style>
