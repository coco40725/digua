<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  buildBranchJob,
  buildMergeRequestJob,
  describeForgeNotice,
  describeRequestKind,
  findDefaultHead,
  formatMergeRequestNumber,
  type AnalysisJob,
  type ChangeListing,
  type MergeRequest,
  type ProjectEntry,
} from '../lib/start-page';

const props = defineProps<{ project: ProjectEntry; listing: ChangeListing | undefined; busy: boolean; error: string; locked: boolean }>();
const emit = defineEmits<{ analyze: [job: AnalysisJob] }>();
const head = ref('');
const base = ref('');
const notice = computed(() => (props.listing ? describeForgeNotice(props.listing) : ''));
const canPickBranches = computed(() => head.value.trim() !== '' && base.value.trim() !== '' && head.value !== base.value && !props.locked);

watch(
  () => props.listing,
  (listing) => {
    base.value = listing?.defaultBase ?? '';
    head.value = listing ? findDefaultHead(listing.branches, listing.defaultBase) : '';
  },
  { immediate: true },
);

function analyzeMergeRequest(listing: ChangeListing, mergeRequest: MergeRequest): void {
  emit('analyze', buildMergeRequestJob(props.project.path, listing, mergeRequest));
}

function analyzeBranches(): void {
  if (canPickBranches.value) {
    emit('analyze', buildBranchJob(props.project.path, head.value.trim(), base.value.trim()));
  }
}
</script>

<template>
  <div class="panel-stack">
    <section class="panel" aria-labelledby="open-requests">
      <h2 id="open-requests" class="panel-title">開著的 {{ listing ? describeRequestKind(listing) : 'MR' }}<span v-if="listing && listing.mergeRequests.length > 0" class="panel-note">{{ notice }}</span></h2>
      <p v-if="busy" class="hint panel-body" role="status">正在讀 {{ project.name }} 的 MR 和 branch…</p>
      <p v-else-if="error" class="error panel-body" role="alert">讀不到 {{ project.name }}：{{ error }}</p>
      <template v-else-if="listing">
        <pre v-if="listing.forgeMessage" class="tool-message code">{{ listing.forgeMessage }}</pre>
        <ul v-if="listing.mergeRequests.length > 0" class="request-list">
          <li v-for="request in listing.mergeRequests" :key="request.number" class="request-row">
            <span class="request-number code">{{ formatMergeRequestNumber(listing, request.number) }}</span>
            <span class="request-title">{{ request.title }}</span>
            <span class="request-branches code" :title="`${request.base} → ${request.head}`">{{ request.base }} → {{ request.head }}{{ request.author ? ` · ${request.author}` : '' }}</span>
            <button type="button" class="action" :disabled="locked" @click="analyzeMergeRequest(listing, request)">分析</button>
          </li>
        </ul>
        <p v-else class="hint panel-body">{{ notice }}也可以貼 MR 連結。</p>
      </template>
    </section>
    <form v-if="listing" class="panel branch-form" aria-labelledby="pick-branches" @submit.prevent="analyzeBranches">
      <h2 id="pick-branches" class="panel-title">自己挑 branch</h2>
      <div class="branch-fields">
        <label class="stacked-label">
          <span>base：要合進去的 branch</span>
          <input v-model="base" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
        </label>
        <svg class="branch-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9.5 4.5 13 8l-3.5 3.5" /></svg>
        <label class="stacked-label">
          <span>head：要審的 branch</span>
          <input v-model="head" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
        </label>
        <button type="submit" class="action" :disabled="!canPickBranches">分析</button>
      </div>
      <datalist id="start-branches">
        <option v-for="branch in listing.branches" :key="branch" :value="branch" />
      </datalist>
    </form>
  </div>
</template>
