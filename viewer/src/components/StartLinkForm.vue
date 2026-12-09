<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { buildLinkJob, type AnalysisJob, type MergeRequestLookup } from '../lib/start-page';

const props = defineProps<{ target: MergeRequestLookup | undefined; defaultBase: string | null; busy: boolean; error: string; locked: boolean }>();
const emit = defineEmits<{ resolve: [link: string]; analyze: [job: AnalysisJob] }>();
const typedLink = ref('');
const base = ref('');
const canAnalyze = computed(() => props.target !== undefined && base.value.trim() !== '' && !props.locked);

watch(
  () => [props.target, props.defaultBase] as const,
  ([target, defaultBase]) => {
    base.value = target?.base ?? defaultBase ?? '';
  },
  { immediate: true },
);

function resolveTypedLink(): void {
  const link = typedLink.value.trim();

  if (link !== '') {
    emit('resolve', link);
  }
}

function analyzeTarget(): void {
  if (props.target && canAnalyze.value) {
    emit('analyze', buildLinkJob(props.target, base.value.trim()));
  }
}
</script>

<template>
  <div class="link-block">
    <form class="path-form" @submit.prevent="resolveTypedLink">
      <label class="sr-only" for="merge-request-link">MR 連結</label>
      <input id="merge-request-link" v-model="typedLink" class="field code" type="url" placeholder="貼上 MR 連結，例如 https://gitlab.example.com/group/project/-/merge_requests/12" autocomplete="off" spellcheck="false">
      <button type="submit" class="action" :disabled="busy">{{ busy ? '讀取中…' : '讀取' }}</button>
    </form>
    <p class="link-help">已經合併的 MR 也可以，digua 會拿合併前的 base 來比。</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form v-if="target" class="link-target" @submit.prevent="analyzeTarget">
      <span class="choice-title">{{ target.title }}</span>
      <span class="choice-detail">
        <span class="code">{{ target.name }}</span>・head 從 origin 抓 <span class="code">{{ target.remoteRef }}</span>
      </span>
      <label class="link-base">
        <span>base：要合進去的 branch</span>
        <input v-model="base" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
      </label>
      <p v-if="target.baseNote" class="hint flush">{{ target.baseNote }}</p>
      <button type="submit" class="action" :disabled="!canAnalyze">分析這個 MR</button>
    </form>
  </div>
</template>

<style scoped src="./start-page.css"></style>
