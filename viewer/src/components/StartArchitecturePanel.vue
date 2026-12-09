<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { buildArchitectureJob, type AnalysisJob, type ChangeListing, type ProjectEntry } from '../lib/start-page';

const props = defineProps<{ project: ProjectEntry; listing: ChangeListing | undefined; busy: boolean; error: string; locked: boolean }>();
const emit = defineEmits<{ analyze: [job: AnalysisJob] }>();
const branch = ref('');
const canOpen = computed(() => branch.value.trim() !== '' && !props.locked);

watch(() => props.listing, (listing) => (branch.value = listing?.defaultBase ?? ''), { immediate: true });

function openArchitecture(): void {
  if (canOpen.value) {
    emit('analyze', buildArchitectureJob(props.project.path, branch.value.trim()));
  }
}
</script>

<template>
  <section class="panel" aria-labelledby="architecture-heading">
    <h2 id="architecture-heading" class="panel-title">系統架構</h2>
    <div class="panel-body architecture-body">
      <p class="architecture-lead">整個專案的地圖：專案、資料夾、類別，以及頁面和 API 一路走到哪些資料表、外部服務。不比對改動，只讀一個 branch，比審 MR 快。</p>
      <p v-if="busy" class="hint" role="status">正在讀 {{ project.name }} 的 branch…</p>
      <p v-else-if="error" class="error" role="alert">讀不到 {{ project.name }}：{{ error }}</p>
      <form v-else class="architecture-form" @submit.prevent="openArchitecture">
        <label class="stacked-label">
          <span>要看哪個 branch</span>
          <input v-model="branch" class="field code" list="architecture-branches" autocomplete="off" spellcheck="false">
        </label>
        <datalist id="architecture-branches">
          <option v-for="name in listing?.branches ?? []" :key="name" :value="name" />
        </datalist>
        <button type="submit" class="action" :disabled="!canOpen">打開架構</button>
      </form>
    </div>
  </section>
</template>
