<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { listExtractSteps, listStageSteps, type AnalysisStatus } from '../start/start-page';

const props = defineProps<{ analysis: AnalysisStatus | undefined; error: string; cancelError: string }>();
const emit = defineEmits<{ cancel: [] }>();
const { t } = useI18n();
const panel = ref<HTMLElement>();
const steps = computed(() => listStageSteps(props.analysis?.stage ?? null, props.analysis?.architectureOnly ?? false));
const extractSteps = computed(() => listExtractSteps(props.analysis?.steps ?? [], props.analysis?.step ?? null));
const currentStep = computed(() => {
  const index = steps.value.findIndex((step) => step.state === 'current');

  return index >= 0 ? index + 1 : Math.max(1, steps.value.filter((step) => step.state === 'done').length);
});
const progressWidth = computed(() => `${steps.value.length === 0 ? 0 : Math.round((currentStep.value / steps.value.length) * 100)}%`);

const cancelLabel = computed(() => t(props.analysis?.canceling ? 'start.analysisPanel.canceling' : 'start.analysisPanel.cancel'));

const runningTitle = computed(() => {
  const key = props.analysis?.architectureOnly ? 'start.analysisPanel.reading' : 'start.analysisPanel.analyzing';

  return t(key, { title: props.analysis?.title ?? '' });
});

function emitCancel(): void {
  emit('cancel');
}

watch(() => props.analysis?.state, async (state) => {
  if (state === 'running' || state === 'failed') {
    await nextTick();
    panel.value?.scrollIntoView({ block: 'nearest' });
  }
}, { immediate: true });
</script>

<template>
  <section v-if="analysis?.state === 'running'" ref="panel" class="step progress" aria-live="polite" aria-busy="true">
    <div class="progress-head">
      <h2>{{ runningTitle }}</h2>
      <span class="progress-count">{{ t('start.analysisPanel.stepCount', { current: currentStep, total: steps.length }) }}</span>
    </div>
    <div class="progress-track" aria-hidden="true"><span class="progress-fill" :style="{ width: progressWidth }" /></div>
    <ol class="stages">
      <li v-for="step in steps" :key="step.key" :class="step.state">
        <span class="stage-mark" aria-hidden="true" />{{ step.label }}
        <span v-if="step.state === 'current'" class="sr-only">{{ t('start.analysisPanel.inProgress') }}</span>
        <ol v-if="step.state === 'current' && extractSteps.length > 0" class="substeps">
          <li v-for="substep in extractSteps" :key="substep.key" :class="substep.state">
            <span class="stage-mark" aria-hidden="true" />{{ substep.label }}
            <span v-if="substep.state === 'current'" class="sr-only">{{ t('start.analysisPanel.inProgress') }}</span>
          </li>
        </ol>
      </li>
    </ol>
    <div class="progress-foot">
      <p class="hint">{{ t('start.analysisPanel.hint') }}</p>
      <button type="button" class="secondary" :disabled="analysis.canceling" @click="emitCancel">{{ cancelLabel }}</button>
    </div>
    <p v-if="cancelError" class="error" role="alert">{{ t('start.analysisPanel.cancelFailed', { error: cancelError }) }}</p>
  </section>
  <section v-else-if="analysis?.state === 'failed'" ref="panel" class="step failed" role="alert">
    <h2>{{ t('start.analysisPanel.failed', { title: analysis.title }) }}</h2>
    <pre class="tool-message code">{{ analysis.message }}</pre>
    <p class="hint">{{ t('start.analysisPanel.failedHint') }}</p>
  </section>
  <p v-else-if="analysis?.state === 'canceled'" class="hint" role="status">{{ t('start.analysisPanel.canceled', { title: analysis.title }) }}</p>
  <p v-if="error" class="error" role="alert">{{ t('start.analysisPanel.startFailed', { error }) }}</p>
</template>
