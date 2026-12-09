<script setup lang="ts">
import { computed } from 'vue';
import { listStageSteps, type AnalysisStatus } from '../lib/start-page';

const props = defineProps<{ analysis: AnalysisStatus | undefined; error: string }>();
const steps = computed(() => listStageSteps(props.analysis?.stage ?? null, props.analysis?.architectureOnly ?? false));
</script>

<template>
  <section v-if="analysis?.state === 'running'" class="step progress" aria-live="polite">
    <h2>{{ analysis.architectureOnly ? '正在讀' : '正在分析' }} {{ analysis.title }}</h2>
    <ol class="stages">
      <li v-for="step in steps" :key="step.key" :class="step.state">
        <span class="stage-mark" aria-hidden="true" />{{ step.label }}
        <span v-if="step.state === 'current'" class="sr-only">（進行中）</span>
      </li>
    </ol>
    <p class="hint">C# 專案要先 build，第一次分析可能要幾分鐘。做好之後會直接打開報告。</p>
  </section>
  <section v-else-if="analysis?.state === 'failed'" class="step failed" role="alert">
    <h2>{{ analysis.title }} 分析失敗</h2>
    <pre class="tool-message code">{{ analysis.message }}</pre>
    <p class="hint">修好之後，在上面重新選一次就會再跑。</p>
  </section>
  <p v-if="error" class="error" role="alert">沒辦法開始分析：{{ error }}</p>
</template>
