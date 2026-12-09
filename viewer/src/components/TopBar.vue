<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { ReportMode } from '../composables/useCanvasNavigation';
import { useReviewContext } from '../composables/useReviewState';
import { countCountedUnits, type UnitKind } from '../lib/review-units';

defineProps<{ detached: boolean }>();
const emit = defineEmits<{ help: []; dock: [] }>();
const state = useReviewContext();
const searchInput = ref<HTMLInputElement>();
const modes: { mode: ReportMode; label: string }[] = [{ mode: 'review', label: 'MR 審核' }, { mode: 'architecture', label: '系統架構' }];
const kinds: { kind: UnitKind; label: string }[] = [{ kind: 'page', label: '頁面' }, { kind: 'api', label: 'API' }];
const formatSha = (sha: string) => sha.slice(0, 7);
const isArchitectureOnly = state.report.base === state.report.head;

function selectMode(mode: ReportMode): void {
  state.mode.value = mode;
  state.select(undefined);
}

function runShortcut(event: KeyboardEvent): void {
  if (event.target instanceof HTMLInputElement || (event.target instanceof Element && event.target.closest('dialog')) || event.metaKey || event.ctrlKey) {
    return;
  }

  const actions: Record<string, () => void> = {
    '/': () => searchInput.value?.focus(),
    f: () => { state.layout.toggleFullCanvas(); state.select(undefined); },
    Escape: () => (state.drawerOpen.value ? state.closeDrawerTab() : state.removeTraceStarts()),
  };
  const action = actions[event.key];

  if (action) {
    event.preventDefault();
    action();
  }
}

onMounted(() => window.addEventListener('keydown', runShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', runShortcut));
</script>

<template>
  <header class="top-bar">
    <span class="logo" aria-hidden="true">D</span>
    <h1>digua</h1>
    <span v-if="isArchitectureOnly" class="revision">系統架構 <span class="code">{{ formatSha(state.report.head) }}</span></span>
    <span v-else class="revision"><span class="code">{{ formatSha(state.report.base) }}</span> → <span class="code">{{ formatSha(state.report.head) }}</span></span>
    <div v-if="!isArchitectureOnly" class="segmented" role="tablist" aria-label="模式">
      <button v-for="option in modes" :key="option.mode" role="tab" :aria-selected="state.mode.value === option.mode" :class="{ active: state.mode.value === option.mode }" @click="selectMode(option.mode)">
        {{ option.label }}
      </button>
    </div>
    <div v-if="state.mode.value === 'review'" class="segmented" role="tablist" aria-label="檢視單位">
      <button v-for="option in kinds" :key="option.kind" role="tab" :aria-selected="state.unitKind.value === option.kind" :class="{ active: state.unitKind.value === option.kind }" @click="state.unitKind.value = option.kind">
        {{ option.label }}<b>{{ countCountedUnits(state.units[option.kind]) }}</b>
      </button>
    </div>
    <label v-if="state.mode.value === 'review'" class="search">
      <span class="search-icon" aria-hidden="true" />
      <input ref="searchInput" v-model="state.query.value" type="search" placeholder="找頁面、API、方法（/）">
    </label>
    <span v-else class="spacer" />
    <button v-if="detached" class="tool detached" title="補充抽屜在另一個視窗，按這裡收回來" @click="emit('dock')">收回補充視窗</button>
    <button class="tool icon" title="全畫布：收起左邊清單、關掉細節（F）" aria-label="全畫布" @click="state.layout.toggleFullCanvas(); state.select(undefined)">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
    </button>
    <button class="tool icon" title="說明" aria-label="說明" @click="emit('help')">
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.75c-.5.2-.8.6-.8 1.1v.45" /><circle class="dot" cx="8" cy="11.6" r=".6" /></svg>
    </button>
  </header>
</template>

<style scoped src="./top-bar.css"></style>
