<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useStartPage } from '../composables/useStartPage';
import type { ProjectEntry, StartView } from '../start/start-page';
import StartAddProject from './StartAddProject.vue';
import StartAnalysisPanel from './StartAnalysisPanel.vue';
import StartProjectRail from './StartProjectRail.vue';
import StartProjectWorkspace from './StartProjectWorkspace.vue';
import StartTrustDialog from './StartTrustDialog.vue';
import StartWelcome from './StartWelcome.vue';

const props = defineProps<{ reportTitle: string | null }>();
const { t } = useI18n();
const page = useStartPage(() => window.location.assign('/'));
const { state } = page;
const addingRequested = ref(false);
const hasProjects = computed(() => state.projects.value.length > 0);
const isAdding = computed(() => addingRequested.value || (state.extractors.value !== undefined && !hasProjects.value));
const hasExtractor = computed(() => Boolean(state.extractors.value?.csharp ?? state.extractors.value?.typescript));
const isAnalyzing = computed(() => state.analysisStarting.value || state.analysis.value?.state === 'running');
const isLocked = computed(() => isAnalyzing.value || !hasExtractor.value);
const hasWorkspace = computed(() => !isAdding.value && state.project.value !== undefined);

watch(state.project, () => (addingRequested.value = false));

function selectProject(project: ProjectEntry): void {
  if (isAnalyzing.value) {
    return;
  }

  addingRequested.value = false;
  void page.selectProject(project);
}

function startAdding(): void {
  if (!isAnalyzing.value) {
    addingRequested.value = true;
  }
}

function stopAdding(): void {
  if (!isAnalyzing.value) {
    addingRequested.value = false;
  }
}

function selectView(view: StartView): void {
  if (!isAnalyzing.value) {
    state.view.value = view;
  }
}

function removeLinkTarget(): void {
  if (!isAnalyzing.value) {
    state.linkTarget.value = undefined;
  }
}
</script>

<template>
  <div class="start-shell">
    <StartProjectRail
      :projects="state.projects.value"
      :selected="state.project.value?.path"
      :adding="isAdding"
      :locked="isAnalyzing"
      :extractors="state.extractors.value"
      :runtimes="state.runtimes.value"
      @select="selectProject"
      @add="startAdding"
    />
    <main class="workspace">
      <p v-if="props.reportTitle && !hasWorkspace" class="current-report">
        <span>{{ t('start.page.currentReport', { title: props.reportTitle }) }}</span>
        <span v-if="isAnalyzing" class="current-report-locked" aria-disabled="true" :title="t('start.page.analyzingLocked')">{{ t('start.page.back') }}</span>
        <a v-else href="/">{{ t('start.page.back') }}</a>
      </p>
      <StartAnalysisPanel v-if="!hasWorkspace" :analysis="state.analysis.value" :error="state.analysisError.value" :cancel-error="state.cancelError.value" @cancel="page.cancelAnalysis" />
      <Transition name="workspace-swap" mode="out-in">
      <StartAddProject v-if="isAdding" :error="state.projectError.value" :can-cancel="hasProjects" @add="page.addProject" @cancel="stopAdding" />
      <StartProjectWorkspace
        v-else-if="state.project.value"
        :key="state.project.value.path"
        :project="state.project.value"
        :listing="state.listing.value"
        :busy="state.listingBusy.value"
        :error="state.listingError.value"
        :locked="isLocked"
        :analyzing="isAnalyzing"
        :analysis="state.analysis.value"
        :analysis-error="state.analysisError.value"
        :cancel-error="state.cancelError.value"
        :current-report-title="props.reportTitle"
        :link-target="state.linkTarget.value"
        :link-busy="state.linkBusy.value"
        :link-error="state.linkError.value"
        :view="state.view.value"
        @update:view="selectView"
        @analyze="page.startAnalysis"
        @cancel-analysis="page.cancelAnalysis"
        @resolve-link="page.loadLinkTarget"
        @dismiss-link="removeLinkTarget"
      />
      <StartWelcome v-else-if="hasProjects" :locked="isAnalyzing" :link-busy="state.linkBusy.value" :link-error="state.linkError.value" @resolve-link="page.loadLinkTarget" />
      </Transition>
    </main>
    <StartTrustDialog :untrusted="state.untrusted.value" :busy="state.trustBusy.value" :error="state.trustError.value" @trust="page.trustRepository" @dismiss="page.dismissTrust" />
  </div>
</template>

<style src="./start-page.css"></style>
