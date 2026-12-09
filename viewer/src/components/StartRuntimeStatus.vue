<script setup lang="ts">
import { computed } from 'vue';
import type { ExtractorPaths, RuntimePaths } from '../lib/start-page';

const props = defineProps<{ extractors: ExtractorPaths | undefined; runtimes: RuntimePaths | undefined }>();
const runtimeRows = computed(() => [
  { language: 'C#', extractor: props.extractors?.csharp ?? null, runtimeName: 'dotnet', runtime: props.runtimes?.dotnet ?? null, variable: 'DIGUA_DOTNET', install: '.NET SDK' },
  { language: 'TypeScript', extractor: props.extractors?.typescript ?? null, runtimeName: 'node', runtime: props.runtimes?.node ?? null, variable: 'DIGUA_NODE', install: 'Node.js' },
]);
function describeRuntime(row: { extractor: string | null; runtime: string | null; runtimeName: string }): string {
  if (row.extractor === null) {
    return '沒有 extractor';
  }

  return row.runtime === null ? `找不到 ${row.runtimeName}` : row.runtimeName;
}

const isReady = (row: { extractor: string | null; runtime: string | null }) => row.extractor !== null && row.runtime !== null;
const describeRow = (row: { extractor: string | null; runtime: string | null }) => [row.extractor ?? '找不到 extractor', row.runtime ?? '找不到執行程式'].join('\n');
const missingRuntimes = computed(() => (props.runtimes ? runtimeRows.value.filter((row) => row.extractor !== null && row.runtime === null) : []));
const isAllReady = computed(() => runtimeRows.value.every((row) => row.extractor === null || row.runtime !== null) && runtimeRows.value.some((row) => row.extractor !== null));
const hasExtractor = computed(() => runtimeRows.value.some((row) => row.extractor !== null));
</script>

<template>
  <section v-if="extractors" class="runtime-status" :class="{ 'all-ready': isAllReady }" aria-labelledby="runtime-heading">
    <h2 id="runtime-heading">分析環境</h2>
    <ul>
      <li v-for="row in runtimeRows" :key="row.language" :title="describeRow(row)">
        <svg v-if="isReady(row)" class="status-icon ready" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
        <svg v-else class="status-icon missing" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        <span class="runtime-language">{{ row.language }}</span>
        <span class="runtime-name">{{ describeRuntime(row) }}</span>
      </li>
    </ul>
    <p v-for="row in missingRuntimes" :key="row.runtimeName" class="error">
      找不到 {{ row.runtimeName }}，{{ row.language }} 專案沒辦法分析。請先裝 {{ row.install }}，或用環境變數 {{ row.variable }} 指定它的完整路徑。
    </p>
    <p v-if="!hasExtractor" class="error">兩個 extractor 都找不到，沒辦法分析。請先 build extractor，或用環境變數 DIGUA_CSHARP_EXTRACTOR、DIGUA_TYPESCRIPT_EXTRACTOR 指定檔案位置。</p>
  </section>
</template>
