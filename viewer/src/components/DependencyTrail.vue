<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { DependencyLayout } from '../filter/dependency-level';
import { countGuardedEdges } from '../filter/edge-guards';
import BreakableText from './BreakableText.vue';
import UiIcon from './UiIcon.vue';

const state = useReviewContext();
const { t } = useI18n();
const LAYOUTS: readonly DependencyLayout[] = ['graph', 'explorer'];
const allUnits = new Map((state.report.architecture?.dependencies?.units ?? []).map((unit) => [unit.id, unit]));
const level = computed(() => state.dependencyLevel.value);
const trail = computed(() => level.value?.trail ?? []);
const isRoot = computed(() => level.value?.scope === undefined);
const hasBoundaryRules = computed(() => state.guards.value.boundarySources.length > 0);
const guardCounts = computed(() => countGuardedEdges(level.value?.edges ?? [], allUnits, state.guards.value.boundarySources));
const boundaryToggleLabel = computed(() => (state.showBoundaryGuards.value
  ? t('guards.mapGuard.toggleCount', guardCounts.value)
  : t('guards.mapGuard.toggle')));

const healthPill = computed(() => {
  const { block, warn, uncovered } = state.guards.value.counts;
  const parts: string[] = [];

  if (block > 0) parts.push(t('guards.health.block', { count: block }, block));
  if (warn > 0) parts.push(t('guards.health.warn', { count: warn }, warn));

  if (parts.length > 0) {
    return { tone: block > 0 ? 'block' : 'warn', text: parts.join(' · ') };
  }

  if (uncovered > 0) {
    return { tone: 'uncovered', text: t('guards.health.uncovered', { count: uncovered }, uncovered) };
  }

  return { tone: 'pass', text: t('guards.health.allPass') };
});

function openRootScope(): void {
  state.openDependencyScope(null);
}

function selectLayout(layout: DependencyLayout): void {
  state.dependencyLayout.value = layout;
}

function openChecks(): void {
  state.openChecks();
}

function toggleBoundaryGuards(): void {
  state.showBoundaryGuards.value = !state.showBoundaryGuards.value;
}
</script>

<template>
  <nav class="dep-trail" :aria-label="t('canvas.dependency.trail')">
    <div class="trail-row">
      <ol>
        <li>
          <button v-if="trail.length > 0" type="button" @click="openRootScope">{{ t('canvas.dependency.root') }}</button>
          <span v-else aria-current="location">{{ t('canvas.dependency.root') }}</span>
        </li>
        <li v-for="(unit, index) in trail" :key="unit.id">
          <UiIcon name="chevron-right" :size="12" class="separator" />
          <button v-if="index < trail.length - 1" type="button" @click="state.openDependencyScope(unit.id)"><BreakableText :text="unit.name" /></button>
          <span v-else aria-current="location"><BreakableText :text="unit.name" /></span>
        </li>
      </ol>
      <div class="trail-tools">
        <button
          v-if="hasBoundaryRules"
          type="button"
          class="guard-toggle"
          :class="{ active: state.showBoundaryGuards.value }"
          :aria-pressed="state.showBoundaryGuards.value"
          :title="t('guards.mapGuard.toggleTitle')"
          @click="toggleBoundaryGuards"
        >
          <span class="guard-toggle-dot" aria-hidden="true" />
          <span>{{ boundaryToggleLabel }}</span>
        </button>
        <button type="button" class="health-pill" :class="healthPill.tone" :title="t('guards.health.openChecks')" @click="openChecks">
          <span class="health-dot" aria-hidden="true" />
          <span>{{ healthPill.text }}</span>
        </button>
        <div v-if="!isRoot" class="segmented" role="group" :aria-label="t('canvas.dependency.layout.label')">
          <button
            v-for="layout in LAYOUTS"
            :key="layout"
            type="button"
            :class="{ active: state.dependencyLayout.value === layout }"
            :aria-pressed="state.dependencyLayout.value === layout"
            @click="selectLayout(layout)"
          >{{ t(`canvas.dependency.layout.${layout}`) }}</button>
        </div>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.dep-trail {
  flex: none;
  padding: var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.trail-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

ol {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
}

ol button,
ol span[aria-current] {
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  text-align: left;
  overflow-wrap: break-word;
}

ol button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
}

ol button:hover {
  border-color: var(--border-strong);
  background: var(--subtle);
}

ol span[aria-current] {
  color: var(--ink-strong);
  font-weight: 600;
}

.separator {
  color: var(--faint);
}

.trail-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.health-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--subtle);
  color: var(--text);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}

.health-pill:hover {
  background: var(--card-hover);
}

.health-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.health-pill.block { border-color: color-mix(in srgb, var(--write) 50%, var(--border)); background: color-mix(in srgb, var(--write) 12%, transparent); color: var(--write); }
.health-pill.warn { border-color: color-mix(in srgb, var(--change) 50%, var(--border)); background: color-mix(in srgb, var(--change) 12%, transparent); color: var(--change); }
.health-pill.pass { border-color: color-mix(in srgb, var(--added) 50%, var(--border)); background: color-mix(in srgb, var(--added) 12%, transparent); color: var(--added); }
.health-pill.uncovered { color: var(--muted); }

.guard-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}

.guard-toggle:hover {
  background: var(--card-hover);
  color: var(--ink);
}

.guard-toggle.active {
  border-color: color-mix(in srgb, var(--added) 60%, var(--border));
  background: color-mix(in srgb, var(--added) 14%, transparent);
  color: var(--added);
}

.guard-toggle-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.segmented {
  display: flex;
  flex: none;
  padding: 3px;
  border-radius: 8px;
  background: var(--subtle);
}

.segmented button {
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: var(--text-xs);
  line-height: 22px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.segmented button:hover {
  color: var(--ink);
}

.segmented .active {
  background: var(--surface);
  color: var(--ink);
  font-weight: 500;
  box-shadow: 0 1px 2px var(--shadow);
}

@media (prefers-reduced-motion: reduce) {
  .segmented button {
    transition: none;
  }
}
</style>
