<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ReportMode } from '../composables/useCanvasNavigation';
import { useReviewContext } from '../composables/useReviewState';
import { countCountedUnits, type UnitKind } from '../view-data/review-units';
import LanguageSwitch from './LanguageSwitch.vue';
import StartPageLink from './StartPageLink.vue';

const props = defineProps<{ detached: boolean; startPage?: boolean; projectName?: string; baseBranch?: string; headBranch?: string }>();
const emit = defineEmits<{ help: []; dock: [] }>();
const { t } = useI18n();
const state = useReviewContext();
const searchInput = ref<HTMLInputElement>();
const modes: { mode: ReportMode; label: string }[] = [{ mode: 'review', label: t('shell.topBar.modeReview') }, { mode: 'architecture', label: t('shell.topBar.modeArchitecture') }];
const kinds: { kind: UnitKind; label: string }[] = [{ kind: 'page', label: t('shell.topBar.unitPage') }, { kind: 'api', label: t('shell.topBar.unitApi') }];
const formatSha = (sha: string) => sha.slice(0, 7);
const isArchitectureOnly = state.report.base === state.report.head;

function parseProjectName(sourceUrl: string | undefined): string | undefined {
  if (sourceUrl === undefined) return undefined;

  const matched = /\/([^/]+?)(?:\/-\/blob|\/blob|\/src)\//.exec(sourceUrl);

  return matched?.[1];
}

const resolvedProject = computed(() => {
  if (props.projectName !== undefined && props.projectName !== '') return props.projectName;

  const fromUrl = parseProjectName(state.report.source_url);

  if (fromUrl !== undefined) return fromUrl;

  const projects = state.report.architecture?.map.projects ?? [];

  return projects.length === 1 ? projects[0]?.name : undefined;
});

function selectMode(mode: ReportMode): void {
  if (mode === 'review') {
    return;
  }

  state.mode.value = mode;
  state.select(undefined);
}

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable) || (target instanceof Element && target.closest('dialog') !== null);
}

function runShortcut(event: KeyboardEvent): void {
  if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey) {
    return;
  }

  const actions: Record<string, () => void> = {
    '/': () => searchInput.value?.focus(),
    f: () => { state.layout.toggleFullCanvas(); state.select(undefined); },
    Escape: () => {
      if (state.drawerOpen.value) {
        state.closeDrawerTab();
      } else if (state.activeCanvasView.value === 'level' && state.dependencyPinnedIds.value.size > 0) {
        state.removeAllDependencyUnits();
        state.dependencyCard.value = undefined;
      } else {
        state.removeTraceStarts();
      }
    },
  };
  const action = actions[event.key];

  if (action) {
    event.preventDefault();
    action();
  }
}

onMounted(() => {
  window.addEventListener('keydown', runShortcut);

  if (resolvedProject.value !== undefined) {
    document.title = `${resolvedProject.value} · digua`;
  }
});
onBeforeUnmount(() => window.removeEventListener('keydown', runShortcut));

function selectUnitKind(kind: UnitKind): void {
  state.unitKind.value = kind;
}

function toggleFullCanvas(): void {
  state.layout.toggleFullCanvas();
  state.select(undefined);
}

function emitDock(): void {
  emit('dock');
}

function emitHelp(): void {
  emit('help');
}
</script>

<template>
  <header class="top-bar">
    <StartPageLink v-if="startPage" />
    <span class="logo" aria-hidden="true">D</span>
    <h1>digua</h1>
    <span v-if="resolvedProject" class="project-name" :title="resolvedProject">{{ resolvedProject }}</span>
    <span v-if="isArchitectureOnly" class="revision">
      {{ t('shell.topBar.architecture') }}
      <span v-if="headBranch" class="code branch">{{ headBranch }}</span>
      <span class="code" :class="{ sha: headBranch }">{{ formatSha(state.report.head) }}</span>
    </span>
    <span v-else class="revision" :title="`${formatSha(state.report.base)} → ${formatSha(state.report.head)}`">
      <span class="code" :class="{ branch: baseBranch }">{{ baseBranch ?? formatSha(state.report.base) }}</span> → <span class="code" :class="{ branch: headBranch }">{{ headBranch ?? formatSha(state.report.head) }}</span>
    </span>
    <div v-if="!isArchitectureOnly" class="segmented" role="tablist" :aria-label="t('shell.topBar.modes')">
      <button v-for="option in modes" :key="option.mode" role="tab" :disabled="option.mode === 'review'" :aria-selected="state.mode.value === option.mode" :class="{ active: state.mode.value === option.mode }" @click="selectMode(option.mode)">
        {{ option.label }}<span v-if="option.mode === 'review'" class="wip-tag">{{ t('shell.topBar.wip') }}</span>
      </button>
    </div>
    <div v-if="state.mode.value === 'review'" class="segmented" role="tablist" :aria-label="t('shell.topBar.units')">
      <button v-for="option in kinds" :key="option.kind" role="tab" :aria-selected="state.unitKind.value === option.kind" :class="{ active: state.unitKind.value === option.kind }" @click="selectUnitKind(option.kind)">
        {{ option.label }}<b>{{ countCountedUnits(state.units[option.kind]) }}</b>
      </button>
    </div>
    <label v-if="state.mode.value === 'review'" class="search">
      <span class="search-icon" aria-hidden="true" />
      <input ref="searchInput" v-model="state.query.value" type="search" :placeholder="t('shell.topBar.search')">
    </label>
    <span v-else class="spacer" />
    <button v-if="detached" class="tool detached" :title="t('shell.topBar.dockTitle')" @click="emitDock">{{ t('shell.topBar.dock') }}</button>
    <button class="tool icon" :title="t('shell.topBar.fullCanvasTitle')" :aria-label="t('shell.topBar.fullCanvas')" @click="toggleFullCanvas">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
    </button>
    <button class="tool icon" :title="t('shell.topBar.help')" :aria-label="t('shell.topBar.help')" @click="emitHelp">
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.75c-.5.2-.8.6-.8 1.1v.45" /><circle class="dot" cx="8" cy="11.6" r=".6" /></svg>
    </button>
    <LanguageSwitch />
  </header>
</template>

<style scoped src="./top-bar.css"></style>
