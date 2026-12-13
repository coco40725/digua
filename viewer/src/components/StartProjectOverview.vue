<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { findLatestArchitecture, formatSavedAt, listOverviewRegions, type SavedReport } from '../start/saved-reports';
import type { StartView } from '../start/start-page';

const props = defineProps<{ reports: SavedReport[]; locked: boolean; opening: string | undefined; view: StartView }>();
const emit = defineEmits<{ open: [label: string]; showArchitecture: [] }>();
const { t } = useI18n();
const latest = computed(() => findLatestArchitecture(props.reports));
const staleArchitecture = computed(() => props.reports.find((report) => report.architectureOnly && report.summary === null));
const regions = computed(() => (latest.value?.summary ? listOverviewRegions(latest.value.summary) : []));
const hasFrontend = computed(() => regions.value.some((region) => region.key === 'frontend' && region.count > 0));
const now = Math.floor(Date.now() / 1000);

const isArchitectureView = computed(() => props.view === 'architecture');
const openLabel = computed(() => (props.opening !== undefined && props.opening === latest.value?.label ? t('start.projectOverview.opening') : t('start.projectOverview.open')));
const staleHint = computed(() => {
  const key = isArchitectureView.value ? 'start.projectOverview.staleFromArchitecture' : 'start.projectOverview.staleFromReview';

  return t(key, { title: staleArchitecture.value?.title ?? '' });
});
const emptyHint = computed(() => t(isArchitectureView.value ? 'start.projectOverview.emptyFromArchitecture' : 'start.projectOverview.emptyFromReview'));

function openLatest(): void {
  if (latest.value) emit('open', latest.value.label);
}

function emitShowArchitecture(): void {
  emit('showArchitecture');
}
</script>

<template>
  <section class="panel overview" aria-labelledby="overview-heading">
    <h2 id="overview-heading" class="panel-title">
      {{ t('start.projectOverview.title') }}
      <span v-if="latest" class="panel-note">{{ t('start.projectOverview.architectureFrom', { time: formatSavedAt(latest.savedAt, now) }) }}</span>
    </h2>
    <div v-if="latest" class="panel-body overview-body">
      <ol class="region-strip" :class="{ 'no-frontend': !hasFrontend }" :aria-label="t('start.projectOverview.regions')">
        <li v-for="region in regions" :key="region.key" class="region-tile" :class="[`region-${region.key}`, { empty: region.count === 0, linked: region.linked }]">
          <span class="region-label">{{ region.label }}</span>
          <span v-if="region.count > 0" class="region-count">{{ region.count }}<small>{{ region.unit }}</small></span>
          <span v-else class="region-none">{{ t('start.projectOverview.none') }}</span>
          <span v-if="region.note" class="region-note">{{ region.note }}</span>
        </li>
      </ol>
      <button type="button" class="secondary" :disabled="locked || opening !== undefined" @click="openLatest">{{ openLabel }}</button>
    </div>
    <div v-else-if="staleArchitecture" class="panel-body overview-empty">
      <p class="hint">{{ staleHint }}</p>
      <button v-if="view !== 'architecture'" type="button" class="secondary" :disabled="locked" @click="emitShowArchitecture">{{ t('start.projectOverview.showArchitecture') }}</button>
    </div>
    <div v-else class="panel-body overview-empty">
      <p class="hint">{{ emptyHint }}</p>
      <button v-if="view !== 'architecture'" type="button" class="secondary" :disabled="locked" @click="emitShowArchitecture">{{ t('start.projectOverview.showArchitecture') }}</button>
    </div>
  </section>
</template>
