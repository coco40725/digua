<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSetupChecks } from '../composables/useSetupChecks';
import { buildEnvironmentRows, countMissingChecks, type EnvironmentRow } from '../start/setup-checks';
import type { ExtractorPaths, RuntimePaths } from '../start/start-page';
import StartSetupPanel from './StartSetupPanel.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ extractors: ExtractorPaths | undefined; runtimes: RuntimePaths | undefined }>();
const { t, locale } = useI18n();
const checks = useSetupChecks(() => locale.value);
const dialogOpen = ref(false);

const environmentRows = computed(() => buildEnvironmentRows(checks.value, props.extractors, props.runtimes));
const missingCount = computed(() => countMissingChecks(checks.value));
const hasMissing = computed(() => missingCount.value > 0);
const isAllReady = computed(() => environmentRows.value.length > 0 && environmentRows.value.every((row) => row.ready) && !hasMissing.value);
const actionLabel = computed(() => (hasMissing.value ? t('start.setupPanel.missingCount', { count: missingCount.value }, missingCount.value) : t('start.setupPanel.details')));

function describeRowValue(row: EnvironmentRow): string {
  if (row.ready) return row.value ?? t('start.setupPanel.ready');
  if (row.missingKey === 'noExtractor') return t('start.runtimeStatus.noExtractor');
  if (row.missingKey === 'runtimeMissing') return t('start.runtimeStatus.runtimeMissing', { runtime: row.runtimeName ?? '' });

  return t('start.setupPanel.notFound');
}

function openDialog(): void {
  dialogOpen.value = true;
}

function closeDialog(): void {
  dialogOpen.value = false;
}
</script>

<template>
  <section v-if="extractors || checks.length > 0" class="runtime-status" :class="{ 'all-ready': isAllReady }" aria-labelledby="runtime-heading">
    <div class="runtime-head">
      <h2 id="runtime-heading">{{ t('start.runtimeStatus.title') }}</h2>
      <button v-if="checks.length > 0" type="button" class="runtime-details" :class="{ warning: hasMissing }" @click="openDialog">
        <span>{{ actionLabel }}</span>
        <UiIcon name="chevron-right" :size="12" />
      </button>
    </div>
    <ul>
      <li v-for="row in environmentRows" :key="row.id">
        <svg v-if="row.ready" class="status-icon ready" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
        <svg v-else class="status-icon missing" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        <span class="runtime-language">{{ row.label }}</span>
        <span class="runtime-name" :class="{ missing: !row.ready }">{{ describeRowValue(row) }}</span>
      </li>
    </ul>
    <StartSetupPanel :open="dialogOpen" :checks="checks" @close="closeDialog" />
  </section>
</template>
