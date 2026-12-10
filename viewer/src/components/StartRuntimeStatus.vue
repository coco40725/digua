<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ExtractorPaths, RuntimePaths } from '../start/start-page';
import DetailToggle from './DetailToggle.vue';

const props = defineProps<{ extractors: ExtractorPaths | undefined; runtimes: RuntimePaths | undefined }>();
const { t } = useI18n();
const runtimeRows = computed(() => [
  { language: 'C#', extractor: props.extractors?.csharp ?? null, runtimeName: 'dotnet', runtime: props.runtimes?.dotnet ?? null, variable: 'DIGUA_DOTNET', install: '.NET SDK' },
  { language: 'TypeScript', extractor: props.extractors?.typescript ?? null, runtimeName: 'node', runtime: props.runtimes?.node ?? null, variable: 'DIGUA_NODE', install: 'Node.js' },
]);
function describeRuntime(row: { extractor: string | null; runtime: string | null; runtimeName: string }): string {
  if (row.extractor === null) {
    return t('start.runtimeStatus.noExtractor');
  }

  return row.runtime === null ? t('start.runtimeStatus.runtimeMissing', { runtime: row.runtimeName }) : row.runtimeName;
}

const isReady = (row: { extractor: string | null; runtime: string | null }) => row.extractor !== null && row.runtime !== null;
const describeRow = (row: { extractor: string | null; runtime: string | null }) => [row.extractor ?? t('start.runtimeStatus.extractorMissing'), row.runtime ?? t('start.runtimeStatus.executableMissing')].join('\n');
const missingRuntimes = computed(() => (props.runtimes ? runtimeRows.value.filter((row) => row.extractor !== null && row.runtime === null) : []));
const isAllReady = computed(() => runtimeRows.value.every((row) => row.extractor === null || row.runtime !== null) && runtimeRows.value.some((row) => row.extractor !== null));
const hasExtractor = computed(() => runtimeRows.value.some((row) => row.extractor !== null));
</script>

<template>
  <section v-if="extractors" class="runtime-status" :class="{ 'all-ready': isAllReady }" aria-labelledby="runtime-heading">
    <h2 id="runtime-heading">{{ t('start.runtimeStatus.title') }}</h2>
    <ul>
      <li v-for="row in runtimeRows" :key="row.language">
        <svg v-if="isReady(row)" class="status-icon ready" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
        <svg v-else class="status-icon missing" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        <span class="runtime-language">{{ row.language }}</span>
        <DetailToggle class="runtime-name" :text="describeRuntime(row)" :detail="describeRow(row)" />
      </li>
    </ul>
    <p v-for="row in missingRuntimes" :key="row.runtimeName" class="error">
      {{ t('start.runtimeStatus.missingRuntime', { runtime: row.runtimeName, language: row.language, install: row.install, variable: row.variable }) }}
    </p>
    <p v-if="!hasExtractor" class="error">{{ t('start.runtimeStatus.noExtractors') }}</p>
  </section>
</template>
