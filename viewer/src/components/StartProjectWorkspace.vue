<script setup lang="ts">
import { toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSavedReports } from '../composables/useSavedReports';
import type { AnalysisJob, ChangeListing, MergeRequestLookup, ProjectEntry, StartView } from '../start/start-page';
import StartArchitecturePanel from './StartArchitecturePanel.vue';
import StartLinkForm from './StartLinkForm.vue';
import StartLinkTarget from './StartLinkTarget.vue';
import StartProjectOverview from './StartProjectOverview.vue';
import StartRecentReports from './StartRecentReports.vue';
import StartReviewPanel from './StartReviewPanel.vue';

const props = defineProps<{
  project: ProjectEntry;
  listing: ChangeListing | undefined;
  busy: boolean;
  error: string;
  locked: boolean;
  linkTarget: MergeRequestLookup | undefined;
  linkBusy: boolean;
  linkError: string;
  view: StartView;
}>();
const emit = defineEmits<{ analyze: [job: AnalysisJob]; resolveLink: [link: string]; dismissLink: []; 'update:view': [view: StartView] }>();
const { t } = useI18n();
const views: { view: StartView; label: string }[] = [{ view: 'review', label: t('start.projectWorkspace.review') }, { view: 'architecture', label: t('start.projectWorkspace.architecture') }];
const saved = useSavedReports(toRef(props, 'project'), () => window.location.assign('/'));

function emitResolveLink(link: string): void {
  emit('resolveLink', link);
}

function emitAnalyze(job: AnalysisJob): void {
  emit('analyze', job);
}

function emitDismissLink(): void {
  emit('dismissLink');
}

function showArchitecture(): void {
  emit('update:view', 'architecture');
}
</script>

<template>
  <div class="project-workspace">
    <header class="workspace-header">
      <div class="workspace-title">
        <h1>{{ project.name }}</h1>
        <p class="workspace-path code">{{ project.path }}</p>
      </div>
      <StartLinkForm :busy="linkBusy" :error="linkError" @resolve="emitResolveLink" />
    </header>
    <StartLinkTarget v-if="linkTarget" :target="linkTarget" :default-base="listing?.defaultBase ?? null" :locked="locked" @analyze="emitAnalyze" @dismiss="emitDismissLink" />
    <div class="segmented" role="tablist" :aria-label="t('start.projectWorkspace.views')">
      <button v-for="option in views" :key="option.view" type="button" role="tab" :aria-selected="view === option.view" :class="{ active: view === option.view }" @click="emit('update:view', option.view)">
        {{ option.label }}
      </button>
    </div>
    <div class="workspace-body">
      <div class="panel-stack">
        <StartArchitecturePanel v-if="view === 'architecture'" :project="project" :listing="listing" :busy="busy" :error="error" :locked="locked" @analyze="emitAnalyze" />
        <StartReviewPanel v-else :project="project" :listing="listing" :busy="busy" :error="error" :locked="locked" @analyze="emitAnalyze" />
        <StartProjectOverview :view="view" :reports="saved.reports.value" :locked="locked" :opening="saved.opening.value" @open="saved.openSavedReport" @show-architecture="showArchitecture" />
      </div>
      <StartRecentReports :reports="saved.reports.value" :error="saved.error.value" :opening="saved.opening.value" :locked="locked" @open="saved.openSavedReport" @rerun="emitAnalyze" />
    </div>
  </div>
</template>
