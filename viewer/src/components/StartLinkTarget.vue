<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { buildLinkJob, type AnalysisJob, type MergeRequestLookup } from '../lib/start-page';

const props = defineProps<{ target: MergeRequestLookup; defaultBase: string | null; locked: boolean }>();
const emit = defineEmits<{ analyze: [job: AnalysisJob]; dismiss: [] }>();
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
</script>

<template>
  <form class="link-target" aria-label="貼上的 MR" @submit.prevent="analyzeTarget">
    <div class="link-target-head">
      <span class="choice-title">{{ target.name }} 的 MR <span class="code">{{ label }}</span> {{ subject }}</span>
      <button type="button" class="link-button" @click="emit('dismiss')">收起</button>
    </div>
    <span class="choice-detail">head 從 origin 抓 <span class="code">{{ target.remoteRef }}</span>；已經合併的 MR 會拿合併前的 base 來比。</span>
    <div class="link-target-row">
      <label class="stacked-label">
        <span>base：要合進去的 branch</span>
        <input v-model="base" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
      </label>
      <button type="submit" class="action" :disabled="!canAnalyze">分析這個 MR</button>
    </div>
    <p v-if="target.baseNote" class="note">{{ target.baseNote }}</p>
  </form>
</template>
