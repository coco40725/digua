<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildLinkJob, type AnalysisJob, type MergeRequestLookup } from '../start/start-page';
import BranchPicker from './BranchPicker.vue';

const props = defineProps<{ target: MergeRequestLookup; defaultBase: string | null; branches: readonly string[]; locked: boolean }>();
const emit = defineEmits<{ analyze: [job: AnalysisJob]; dismiss: [] }>();
const { t } = useI18n();
const base = ref('');
const label = computed(() => props.target.title.split(' ')[0] ?? '');
const subject = computed(() => props.target.title.slice(label.value.length).trim());
const canAnalyze = computed(() => base.value.trim() !== '' && !props.locked);

watch(
  () => [props.target, props.defaultBase] as const,
  ([target, defaultBase]) => {
    base.value = target.base ?? defaultBase ?? '';
  },
  { immediate: true },
);

function analyzeTarget(): void {
  if (canAnalyze.value) {
    emit('analyze', buildLinkJob(props.target, base.value.trim()));
  }
}

function emitDismiss(): void {
  if (!props.locked) {
    emit('dismiss');
  }
}
</script>

<template>
  <form class="link-target" :aria-label="t('start.linkTarget.label')" @submit.prevent="analyzeTarget">
    <div class="link-target-head">
      <i18n-t keypath="start.linkTarget.heading" tag="span" class="choice-title">
        <template #name>{{ target.name }}</template>
        <template #number><span class="code">{{ label }}</span></template>
        <template #subject>{{ subject }}</template>
      </i18n-t>
      <button type="button" class="link-button" :disabled="locked" @click="emitDismiss">{{ t('start.linkTarget.dismiss') }}</button>
    </div>
    <i18n-t keypath="start.linkTarget.detail" tag="span" class="choice-detail">
      <template #ref><span class="code">{{ target.remoteRef }}</span></template>
    </i18n-t>
    <div class="link-target-row">
      <label class="stacked-label">
        <span>{{ t('start.linkTarget.baseLabel') }}</span>
        <BranchPicker v-model="base" :branches="branches" :disabled="locked" />
      </label>
      <button type="submit" class="action" :disabled="!canAnalyze">{{ t('start.linkTarget.analyze') }}</button>
    </div>
    <p v-if="target.baseNote" class="note">{{ target.baseNote }}</p>
  </form>
</template>
