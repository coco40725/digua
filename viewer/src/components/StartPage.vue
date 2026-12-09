<script setup lang="ts">
import { computed } from 'vue';
import { useStartPage } from '../composables/useStartPage';
import StartAnalysisPanel from './StartAnalysisPanel.vue';
import StartChangeStep from './StartChangeStep.vue';
import StartProjectStep from './StartProjectStep.vue';

const props = defineProps<{ reportTitle: string | null }>();
const page = useStartPage(() => window.location.assign('/'));
const { state } = page;
const extractorRows = computed(() => [
  { language: 'C#', path: state.extractors.value?.csharp ?? null },
  { language: 'TypeScript', path: state.extractors.value?.typescript ?? null },
]);
const hasExtractor = computed(() => extractorRows.value.some((row) => row.path !== null));
const isRunning = computed(() => state.analysis.value?.state === 'running');
</script>

<template>
  <div class="start-page">
    <header class="start-header">
      <span class="logo" aria-hidden="true">地</span>
      <h1>digua</h1>
      <p>選一個專案和 MR，digua 會分析這次改動會影響到哪些頁面、API 和資料表。</p>
    </header>
    <p v-if="props.reportTitle" class="current-report">
      目前開著的報告：{{ props.reportTitle }}<a href="/">回去看</a>
    </p>
    <StartProjectStep :projects="state.projects.value" :selected="state.project.value?.path" :error="state.projectError.value" @select="page.selectProject" @add="page.addProject" />
    <StartChangeStep
      :project="state.project.value"
      :listing="state.listing.value"
      :busy="state.listingBusy.value"
      :error="state.listingError.value"
      :locked="isRunning || !hasExtractor"
      @analyze="page.startAnalysis"
    />
    <StartAnalysisPanel :analysis="state.analysis.value" :error="state.analysisError.value" />
    <footer class="extractors">
      <h2>Extractor</h2>
      <p v-for="row in extractorRows" :key="row.language">
        <span class="language">{{ row.language }}</span>
        <span v-if="row.path" class="code">{{ row.path }}</span>
        <span v-else class="missing">找不到</span>
      </p>
      <p v-if="state.extractors.value && !hasExtractor" class="warning">
        兩個 extractor 都找不到，沒辦法分析。請先 build extractor，或用環境變數 DIGUA_CSHARP_EXTRACTOR、DIGUA_TYPESCRIPT_EXTRACTOR 指定檔案位置。
      </p>
    </footer>
  </div>
</template>

<style scoped src="./start-page.css"></style>
