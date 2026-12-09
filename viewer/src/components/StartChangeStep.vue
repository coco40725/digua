<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  buildBranchJob,
  buildMergeRequestJob,
  describeForgeNotice,
  findDefaultHead,
  formatMergeRequestNumber,
  type AnalysisJob,
  type ChangeListing,
  type MergeRequest,
  type MergeRequestLookup,
  type ProjectEntry,
} from '../lib/start-page';
import StartLinkForm from './StartLinkForm.vue';

const props = defineProps<{
  project: ProjectEntry | undefined;
  listing: ChangeListing | undefined;
  busy: boolean;
  error: string;
  locked: boolean;
  linkTarget: MergeRequestLookup | undefined;
  linkBusy: boolean;
  linkError: string;
}>();
const emit = defineEmits<{ analyze: [job: AnalysisJob]; resolveLink: [link: string] }>();
const head = ref('');
const base = ref('');
const notice = computed(() => (props.listing ? describeForgeNotice(props.listing) : ''));
const canPickBranches = computed(() => head.value.trim() !== '' && base.value.trim() !== '' && head.value !== base.value && !props.locked);

watch(() => props.listing, (listing) => {
  base.value = listing?.defaultBase ?? '';
  head.value = listing ? findDefaultHead(listing.branches, listing.defaultBase) : '';
});

function analyzeMergeRequest(listing: ChangeListing, mergeRequest: MergeRequest): void {
  if (props.project) {
    emit('analyze', buildMergeRequestJob(props.project.path, listing, mergeRequest));
  }
}

function analyzeBranches(): void {
  if (props.project && canPickBranches.value) {
    emit('analyze', buildBranchJob(props.project.path, head.value.trim(), base.value.trim()));
  }
}
</script>

<template>
  <section class="step" aria-labelledby="change-step">
    <header class="step-header">
      <h2 id="change-step"><span class="step-number">2</span>選 MR</h2>
      <span v-if="project" class="step-context code">{{ project.name }}</span>
    </header>
    <StartLinkForm
      :target="linkTarget"
      :default-base="listing?.defaultBase ?? null"
      :busy="linkBusy"
      :error="linkError"
      :locked="locked"
      @resolve="emit('resolveLink', $event)"
      @analyze="emit('analyze', $event)"
    />
    <h3 class="list-heading">或從清單挑</h3>
    <p v-if="!project" class="hint flush">先在上面選一個專案，就會列出它的 MR 和 branch。</p>
    <p v-else-if="busy" class="hint" role="status">正在讀 {{ project.name }} 的 MR 和 branch…</p>
    <p v-else-if="error" class="error" role="alert">讀不到 {{ project.name }}：{{ error }}</p>
    <template v-else-if="listing">
      <p class="hint">{{ notice }}</p>
      <pre v-if="listing.forgeMessage" class="tool-message code">{{ listing.forgeMessage }}</pre>
      <ul v-if="listing.mergeRequests.length > 0" class="choices">
        <li v-for="request in listing.mergeRequests" :key="request.number" class="change-row">
          <span class="choice-title">{{ formatMergeRequestNumber(listing, request.number) }} {{ request.title }}</span>
          <span class="choice-detail"><span class="code">{{ request.base }} → {{ request.head }}</span>{{ request.author ? `・${request.author}` : '' }}</span>
          <button type="button" class="action" :disabled="locked" @click="analyzeMergeRequest(listing, request)">分析</button>
        </li>
      </ul>
      <form class="branch-form" @submit.prevent="analyzeBranches">
        <h3>自己挑 branch</h3>
        <label>
          <span>head：要審的 branch</span>
          <input v-model="head" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
        </label>
        <label>
          <span>base：要合進去的 branch</span>
          <input v-model="base" class="field code" list="start-branches" autocomplete="off" spellcheck="false">
        </label>
        <datalist id="start-branches">
          <option v-for="branch in listing.branches" :key="branch" :value="branch" />
        </datalist>
        <button type="submit" class="action" :disabled="!canPickBranches">分析這兩個 branch</button>
      </form>
    </template>
  </section>
</template>

<style scoped src="./start-page.css"></style>
