<script setup lang="ts">
import { computed } from 'vue';
import { useStartPage } from '../composables/useStartPage';
import StartAnalysisPanel from './StartAnalysisPanel.vue';
import StartChangeStep from './StartChangeStep.vue';
import StartProjectStep from './StartProjectStep.vue';
import StartTrustDialog from './StartTrustDialog.vue';

const props = defineProps<{ reportTitle: string | null }>();
const page = useStartPage(() => window.location.assign('/'));
const { state } = page;
const extractorRows = computed(() => [
  { language: 'C#', path: state.extractors.value?.csharp ?? null, runtimeName: 'dotnet', runtime: state.runtimes.value?.dotnet ?? null, variable: 'DIGUA_DOTNET', install: '.NET SDK' },
  { language: 'TypeScript', path: state.extractors.value?.typescript ?? null, runtimeName: 'node', runtime: state.runtimes.value?.node ?? null, variable: 'DIGUA_NODE', install: 'Node.js' },
]);
const missingRuntimes = computed(() => (state.runtimes.value ? extractorRows.value.filter((row) => row.path !== null && row.runtime === null) : []));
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
      :link-target="state.linkTarget.value"
      :link-busy="state.linkBusy.value"
      :link-error="state.linkError.value"
      @analyze="page.startAnalysis"
      @resolve-link="page.loadLinkTarget"
    />
    <StartAnalysisPanel :analysis="state.analysis.value" :error="state.analysisError.value" />
    <StartTrustDialog :untrusted="state.untrusted.value" :busy="state.trustBusy.value" :error="state.trustError.value" @trust="page.trustRepository" @dismiss="page.dismissTrust" />
    <footer class="extractors">
      <h2>Extractor</h2>
      <p v-for="row in extractorRows" :key="row.language">
        <span class="language">{{ row.language }}</span>
        <span class="extractor-detail">
          <span v-if="row.path" class="code">{{ row.path }}</span>
          <span v-else class="missing">找不到</span>
          <span v-if="row.path && state.runtimes.value" class="runtime">
            用 {{ row.runtimeName }} 執行：<span v-if="row.runtime" class="code">{{ row.runtime }}</span><span v-else class="missing">找不到</span>
          </span>
        </span>
      </p>
      <p v-for="row in missingRuntimes" :key="row.runtimeName" class="warning">
        找不到 {{ row.runtimeName }}，{{ row.language }} 專案沒辦法分析。請先裝 {{ row.install }}；裝在特別的位置的話，用環境變數 {{ row.variable }} 指定它的完整路徑。
      </p>
      <p v-if="state.extractors.value && !hasExtractor" class="warning">
        兩個 extractor 都找不到，沒辦法分析。請先 build extractor，或用環境變數 DIGUA_CSHARP_EXTRACTOR、DIGUA_TYPESCRIPT_EXTRACTOR 指定檔案位置。
      </p>
    </footer>
  </div>
</template>

<style scoped src="./start-page.css"></style>
