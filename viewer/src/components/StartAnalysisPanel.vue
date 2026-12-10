<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { listStageSteps, type AnalysisStatus } from '../start/start-page';

const props = defineProps<{ analysis: AnalysisStatus | undefined; error: string }>();
const { t } = useI18n();
const steps = computed(() => listStageSteps(props.analysis?.stage ?? null, props.analysis?.architectureOnly ?? false));

const runningTitle = computed(() => {
  const key = props.analysis?.architectureOnly ? 'start.analysisPanel.reading' : 'start.analysisPanel.analyzing';

  return t(key, { title: props.analysis?.title ?? '' });
});
</script>

<template>
  <section v-if="analysis?.state === 'running'" class="step progress" aria-live="polite">
    <h2>{{ runningTitle }}</h2>
    <ol class="stages">
      <li v-for="step in steps" :key="step.key" :class="step.state">
        <span class="stage-mark" aria-hidden="true" />{{ step.label }}
        <span v-if="step.state === 'current'" class="sr-only">{{ t('start.analysisPanel.inProgress') }}</span>
      </li>
    </ol>
    <p class="hint">{{ t('start.analysisPanel.hint') }}</p>
  </section>
  <section v-else-if="analysis?.state === 'failed'" class="step failed" role="alert">
    <h2>{{ t('start.analysisPanel.failed', { title: analysis.title }) }}</h2>
    <pre class="tool-message code">{{ analysis.message }}</pre>
    <p class="hint">{{ t('start.analysisPanel.failedHint') }}</p>
  </section>
  <p v-if="error" class="error" role="alert">{{ t('start.analysisPanel.startFailed', { error }) }}</p>
</template>
