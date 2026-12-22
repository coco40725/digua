<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFreshness } from '../composables/useFreshness';
import { describeFreshness, describeRerunTitle } from '../start/freshness';
import { listStageSteps } from '../start/start-page';
import DetailToggle from './DetailToggle.vue';

const { t } = useI18n();
const { freshness, rerun, rerunError, cancelError, startRerun, cancelRerun } = useFreshness(() => window.location.reload());
const isRunning = computed(() => rerun.value?.state === 'running');
const hint = computed(() => freshness.value && describeFreshness(freshness.value));
const hintClasses = computed(() => ({ notice: hint.value?.tone === 'notice' }));
const rerunTitle = computed(() => (freshness.value ? describeRerunTitle(freshness.value) : ''));
const stageLabel = computed(() => {
  const steps = listStageSteps(rerun.value?.stage ?? null, rerun.value?.architectureOnly ?? false);

  return steps.find((step) => step.state === 'current')?.label ?? '';
});

const cancelLabel = computed(() => t(rerun.value?.canceling ? 'freshness.canceling' : 'freshness.cancel'));

function stopRerun(): void {
  void cancelRerun();
}

function analyzeAgain(): void {
  void startRerun();
}
</script>

<template>
  <span v-if="freshness" class="freshness" data-testid="freshness">
    <template v-if="isRunning">
      <span class="text running" role="status">{{ t('freshness.rerunning', { stage: stageLabel }) }}</span>
      <DetailToggle v-if="cancelError" class="text problem" :text="t('freshness.cancelFailed')" :detail="cancelError" />
      <button type="button" class="rerun" :disabled="rerun?.canceling" @click="stopRerun">{{ cancelLabel }}</button>
    </template>
    <template v-else>
      <DetailToggle v-if="hint" class="text" :class="hintClasses" :text="hint.text" :detail="hint.title" />
      <DetailToggle v-if="rerunError" class="text problem" :text="t('freshness.rerunFailed')" :detail="rerunError" />
      <button v-if="freshness.rerun" type="button" class="rerun" :title="rerunTitle" @click="analyzeAgain">{{ t('freshness.rerun') }}</button>
    </template>
  </span>
</template>

<style scoped>
.freshness {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.text {
  min-width: 0;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.text.notice,
.text.problem {
  color: var(--change);
}

.text.running {
  color: var(--ink);
}

.rerun {
  flex-shrink: 0;
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}

.rerun:disabled {
  color: var(--muted);
  cursor: not-allowed;
}

.rerun:hover:not(:disabled) {
  border-color: var(--border-strong);
  background: var(--subtle);
}

.rerun:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
</style>
