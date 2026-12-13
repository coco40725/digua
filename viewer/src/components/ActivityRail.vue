<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { LeftTab } from '../composables/useLayoutPrefs';
import { useReviewContext } from '../composables/useReviewState';
import { useTerminalDockContext } from '../composables/useTerminalDock';

interface RailItem {
  tab: LeftTab;
  label: string;
  strokes: string[];
}

const { t } = useI18n();
const PATHS: RailItem = { tab: 'paths', label: t('shell.tabs.paths'), strokes: ['M4.6 3H9a2 2 0 0 1 0 4H7a2 2 0 0 0 0 4h4.4', 'M3 1.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8', 'M13 11.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8'] };
const FILES: RailItem = { tab: 'files', label: t('shell.tabs.files'), strokes: ['M3 1.5h6l4 4v9H3z', 'M9 1.5v4h4'] };
const CANVAS_STROKES = ['M1.5 4a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 14.5 4v8a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 12z', 'M6 2.5v11'];
const LEVEL_STROKES = ['M8 2L2 5.5L8 9L14 5.5Z', 'M2 8.5L8 12L14 8.5', 'M2 11.5L8 15L14 11.5'];
const SCHEMA_STROKES = ['M3 4.2c0-1.2 2.2-2.2 5-2.2s5 1 5 2.2S10.8 6.4 8 6.4S3 5.4 3 4.2z', 'M3 4.2v7.6c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2V4.2', 'M3 8c0 1.2 2.2 2.2 5 2.2s5-1 5-2.2'];
const CANVAS: RailItem = { tab: 'canvas', label: t('shell.tabs.canvas'), strokes: CANVAS_STROKES };
const SCHEMA: RailItem = { tab: 'canvas', label: t('shell.tabs.schema'), strokes: SCHEMA_STROKES };

const TERMINAL_STROKES = ['M2 3.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5z', 'M4.5 6l2 2l-2 2', 'M8 10.5h3.5'];

const state = useReviewContext();
const terminal = useTerminalDockContext();
const isArchitecture = computed(() => state.mode.value === 'architecture');
const dynamicViewItem = computed<RailItem>(() => {
  if (state.activeCanvasView.value === 'schema') return SCHEMA;
  if (state.activeCanvasView.value === 'level') return { tab: 'canvas', label: t('shell.tabs.level'), strokes: LEVEL_STROKES };

  return { tab: 'canvas', label: t('shell.tabs.picked'), strokes: CANVAS_STROKES };
});
const reviewCanvasItem = computed<RailItem>(() => (state.activeCanvasView.value === 'schema' ? SCHEMA : CANVAS));
const railItems = computed(() => (
  isArchitecture.value
    ? [dynamicViewItem.value, PATHS, FILES]
    : [PATHS, FILES, reviewCanvasItem.value]
));
const openTab = computed(() => (state.layout.listCollapsed.value ? undefined : state.layout.leftTab.value));

const terminalTitle = computed(() => (terminal.shown.value ? t('terminal.rail.hide') : t('terminal.rail.show')));

function describeRailTitle(item: RailItem): string {
  if (openTab.value !== item.tab) return item.label;

  return t('shell.activityRail.collapse', { tab: item.label });
}

function toggleTab(tab: LeftTab): void {
  if (openTab.value === tab) {
    state.layout.listCollapsed.value = true;
    return;
  }

  state.layout.leftTab.value = tab;
  state.layout.listCollapsed.value = false;
}
</script>

<template>
  <nav class="activity-rail" :aria-label="t('shell.activityRail.label')">
    <button
      v-for="item in railItems"
      :key="item.tab"
      type="button"
      :class="{ active: openTab === item.tab }"
      :aria-pressed="openTab === item.tab"
      :aria-label="item.label"
      :title="describeRailTitle(item)"
      @click="toggleTab(item.tab)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path v-for="stroke in item.strokes" :key="stroke" :d="stroke" /></svg>
    </button>
    <button
      v-if="terminal.available.value"
      type="button"
      class="terminal"
      :class="{ active: terminal.shown.value }"
      :aria-pressed="terminal.shown.value"
      :aria-label="t('terminal.panel.title')"
      :title="terminalTitle"
      @click="terminal.toggle"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path v-for="stroke in TERMINAL_STROKES" :key="stroke" :d="stroke" /></svg>
    </button>
  </nav>
</template>

<style scoped>
.activity-rail {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-1);
  width: 48px;
  padding: var(--space-2) 0;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

button {
  position: relative;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

button.terminal {
  margin-top: auto;
}

button:hover {
  background: var(--subtle);
  color: var(--ink);
}

button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

button.active {
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
  background: var(--accent-soft);
  color: var(--accent);
}

svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
