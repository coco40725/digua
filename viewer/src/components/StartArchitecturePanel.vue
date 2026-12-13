<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildArchitectureJob, type AnalysisJob, type ChangeListing, type ProjectEntry } from '../start/start-page';

const props = defineProps<{ project: ProjectEntry; listing: ChangeListing | undefined; busy: boolean; error: string; locked: boolean; analyzing: boolean }>();
const emit = defineEmits<{ analyze: [job: AnalysisJob] }>();
const { t } = useI18n();
const branch = ref('');
const canOpen = computed(() => branch.value.trim() !== '' && !props.locked);
const buttonLabel = computed(() => (props.analyzing ? t('start.architecturePanel.opening') : t('start.architecturePanel.open')));

watch(() => props.listing, (listing) => (branch.value = listing?.defaultBase ?? ''), { immediate: true });

function openArchitecture(): void {
  if (canOpen.value) {
    emit('analyze', buildArchitectureJob(props.project.path, branch.value.trim()));
  }
}
</script>

<template>
  <section class="panel" aria-labelledby="architecture-heading">
    <h2 id="architecture-heading" class="panel-title">{{ t('start.architecturePanel.title') }}</h2>
    <div class="panel-body architecture-body">
      <p class="architecture-lead">{{ t('start.architecturePanel.lead') }}</p>
      <p v-if="busy" class="hint" role="status">{{ t('start.architecturePanel.loading', { name: project.name }) }}</p>
      <p v-else-if="error" class="error" role="alert">{{ t('start.architecturePanel.unreadable', { name: project.name, error }) }}</p>
      <form v-else class="architecture-form" @submit.prevent="openArchitecture">
        <label class="stacked-label">
          <span>{{ t('start.architecturePanel.branchLabel') }}</span>
          <input v-model="branch" class="field code" list="architecture-branches" :disabled="analyzing" autocomplete="off" spellcheck="false">
        </label>
        <datalist id="architecture-branches">
          <option v-for="name in listing?.branches ?? []" :key="name" :value="name" />
        </datalist>
        <button type="submit" class="action" :class="{ loading: analyzing }" :disabled="!canOpen" :aria-busy="analyzing">
          <svg v-if="analyzing" class="action-spinner" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" /></svg>
          <span>{{ buttonLabel }}</span>
        </button>
      </form>
    </div>
  </section>
</template>
