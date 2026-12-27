<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RailTab } from '../composables/useRailTab';
import { useReviewContext } from '../composables/useReviewState';
import { useTerminalDockContext } from '../composables/useTerminalDock';

interface RailItem {
  tab: RailTab;
  label: string;
  strokes: string[];
}

const { t } = useI18n();
const PATHS: RailItem = { tab: 'paths', label: t('shell.tabs.paths'), strokes: ['M4.6 3H9a2 2 0 0 1 0 4H7a2 2 0 0 0 0 4h4.4', 'M3 1.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8', 'M13 11.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8'] };
const FILES: RailItem = { tab: 'files', label: t('shell.tabs.files'), strokes: ['M3 1.5h6l4 4v9H3z', 'M9 1.5v4h4'] };
const CANVAS_STROKES = ['M1.5 4a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 14.5 4v8a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 12z', 'M6 2.5v11'];
const CANVAS: RailItem = { tab: 'canvas', label: t('shell.tabs.canvas'), strokes: CANVAS_STROKES };
const SCHEMA_STROKES = ['M2.5 3.8c0-1.2 2.5-2.1 5.5-2.1s5.5.9 5.5 2.1s-2.5 2.1-5.5 2.1s-5.5-.9-5.5-2.1z', 'M2.5 3.8v8.4c0 1.2 2.5 2.1 5.5 2.1s5.5-.9 5.5-2.1V3.8', 'M2.5 8c0 1.2 2.5 2.1 5.5 2.1s5.5-.9 5.5-2.1'];
const SCHEMA: RailItem = { tab: 'schema', label: t('shell.tabs.schema'), strokes: SCHEMA_STROKES };
const CHECKS: RailItem = { tab: 'checks', label: t('guards.tab'), strokes: ['M8 1.5l5.5 2v4c0 3.4-2.3 5.9-5.5 7c-3.2-1.1-5.5-3.6-5.5-7v-4z', 'M5.5 7.8l1.9 1.9l3.3-3.5'] };

const TERMINAL_STROKES = ['M2 3.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5z', 'M4.5 6l2 2l-2 2', 'M8 10.5h3.5'];

const state = useReviewContext();
const terminal = useTerminalDockContext();
const isArchitecture = computed(() => state.mode.value === 'architecture');
const mapItems = computed(() => (isArchitecture.value ? [CANVAS, PATHS, FILES] : [PATHS, FILES, CANVAS]));
const screenItems = computed(() => [...(state.schemaSummaries.value.length > 0 ? [SCHEMA] : []), ...(isArchitecture.value ? [CHECKS] : [])]);
const railGroups = computed(() => [mapItems.value, screenItems.value].filter((group) => group.length > 0));
const guardBadge = computed(() => {
  const { block, warn, uncovered } = state.guards.value.counts;

  if (block > 0) return { tone: 'block', text: String(block) };
  if (warn > 0) return { tone: 'warn', text: String(warn) };
  if (uncovered > 0) return { tone: 'uncovered', text: String(uncovered) };

  return { tone: 'pass', text: '✓' };
});

const terminalTitle = computed(() => (terminal.shown.value ? t('terminal.rail.hide') : t('terminal.rail.show')));

function isTabOpen(tab: RailTab): boolean {
  return state.railTab.value === tab && !state.layout.listCollapsed.value;
}

function describeRailTitle(item: RailItem): string {
  return isTabOpen(item.tab) ? t('shell.activityRail.collapse', { tab: item.label }) : item.label;
}

function toggleTab(tab: RailTab): void {
  if (isTabOpen(tab)) {
    state.layout.listCollapsed.value = true;
  } else {
    state.openRailTab(tab);
  }
}
</script>

<template>
  <nav class="activity-rail" :aria-label="t('shell.activityRail.label')">
    <div v-for="group in railGroups" :key="group[0]?.tab" class="rail-group">
      <button
        v-for="item in group"
        :key="item.tab"
        type="button"
        :class="{ active: state.railTab.value === item.tab }"
        :aria-pressed="state.railTab.value === item.tab"
        :title="describeRailTitle(item)"
        @click="toggleTab(item.tab)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path v-for="stroke in item.strokes" :key="stroke" :d="stroke" /></svg>
        <span>{{ item.label }}</span>
        <span v-if="item.tab === 'checks'" class="badge" :class="guardBadge.tone">{{ guardBadge.text }}</span>
      </button>
    </div>
    <button
      v-if="terminal.available.value"
      type="button"
      class="terminal"
      :class="{ active: terminal.shown.value }"
      :aria-pressed="terminal.shown.value"
      :title="terminalTitle"
      @click="terminal.toggle"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path v-for="stroke in TERMINAL_STROKES" :key="stroke" :d="stroke" /></svg>
      <span>{{ t('terminal.panel.title') }}</span>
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
  width: 68px;
  padding: var(--space-2) 0;
  overflow-y: auto;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

.rail-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
}

.rail-group + .rail-group {
  margin-top: var(--space-1);
  padding-top: var(--space-2);
  border-top: 1px solid var(--border);
}

button {
  position: relative;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 3px;
  width: 60px;
  height: 48px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  line-height: 16px;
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

.badge {
  position: absolute;
  top: 2px;
  right: 6px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  text-align: center;
}

.badge.block { background: color-mix(in srgb, var(--write) 22%, var(--surface)); color: var(--write); }
.badge.warn { background: color-mix(in srgb, var(--change) 22%, var(--surface)); color: var(--change); }
.badge.pass { background: color-mix(in srgb, var(--added) 20%, var(--surface)); color: var(--added); }
.badge.uncovered { background: var(--subtle); color: var(--muted); }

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
