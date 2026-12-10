<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { DependencyLayout } from '../filter/dependency-level';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ docked: boolean }>();
const state = useReviewContext();
const { t } = useI18n();
const config = state.report.coverage.architecture_config;
const LAYOUTS: readonly DependencyLayout[] = ['graph', 'matrix'];
const level = computed(() => state.dependencyLevel.value);
const trail = computed(() => level.value?.trail ?? []);
const cycleCount = computed(() => level.value?.cycles.length ?? 0);
const violationCount = computed(() => level.value?.edges.filter((edge) => edge.violation === true).length ?? 0);
const isRoot = computed(() => level.value?.scope === undefined);
const skippedText = computed(() => {
  const tests = level.value?.skippedTestClasses ?? 0;
  const rootFiles = level.value?.skippedRootFiles ?? 0;
  const parts = [tests > 0 ? t('canvas.dependency.skippedTests', { count: tests }, tests) : '', rootFiles > 0 ? t('canvas.dependency.skippedRootFiles', { count: rootFiles }, rootFiles) : ''].filter(Boolean);

  return isRoot.value && parts.length > 0 ? t('canvas.dependency.skipped', { parts: parts.join(t('canvas.listSeparator')) }) : '';
});
const configClasses = computed(() => ({ problem: config?.error !== undefined }));
const configText = computed(() => {
  if (config === undefined) {
    return t('canvas.dependency.config.missing');
  }

  if (config.error !== undefined) {
    return t('canvas.dependency.config.error', { path: config.path, error: config.error });
  }

  const unmatched = config.unmatched_layers ?? [];

  return unmatched.length > 0
    ? t('canvas.dependency.config.unmatched', { path: config.path, count: unmatched.length, names: unmatched.join(t('canvas.listSeparator')) }, unmatched.length)
    : t('canvas.dependency.config.checked', { path: config.path });
});

function openRootScope(): void {
  state.openDependencyScope(null);
}

function selectLayout(layout: DependencyLayout): void {
  state.dependencyLayout.value = layout;
}
</script>

<template>
  <nav class="dep-trail" :class="{ docked: props.docked }" :aria-label="t('canvas.dependency.trail')">
    <div class="trail-row">
      <ol>
        <li>
          <button v-if="trail.length > 0" type="button" @click="openRootScope">{{ t('canvas.dependency.root') }}</button>
          <span v-else aria-current="location">{{ t('canvas.dependency.root') }}</span>
        </li>
        <li v-for="(unit, index) in trail" :key="unit.id">
          <UiIcon name="chevron-right" :size="12" class="separator" />
          <button v-if="index < trail.length - 1" type="button" @click="state.openDependencyScope(unit.id)">{{ unit.name }}</button>
          <span v-else aria-current="location">{{ unit.name }}</span>
        </li>
      </ol>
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
    <p class="facts">
      <span v-if="cycleCount > 0" class="problem">{{ t('canvas.dependency.cycles', { count: cycleCount }, cycleCount) }}</span>
      <span v-if="violationCount > 0" class="problem">{{ t('canvas.dependency.violations', { count: violationCount }, violationCount) }}</span>
      <span v-if="skippedText" :title="t('canvas.dependency.skippedHint')">{{ skippedText }}</span>
      <span class="config" :class="configClasses" :title="configText">{{ configText }}</span>
    </p>
  </nav>
</template>

<style scoped>
.dep-trail {
  position: absolute;
  top: var(--space-4);
  left: var(--space-4);
  z-index: 5;
  max-width: min(720px, calc(100% - 2 * var(--space-4)));
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
}

.dep-trail.docked {
  position: relative;
  top: auto;
  left: auto;
  flex: none;
  align-self: flex-start;
  margin: var(--space-4) var(--space-4) var(--space-3);
}

.trail-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

ol {
  display: flex;
  flex: 1;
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
  max-width: 220px;
  overflow: hidden;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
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

.segmented {
  display: flex;
  flex: none;
  padding: 3px;
  border-radius: 8px;
  background: var(--subtle);
}

.segmented button {
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 24px;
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

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  margin: var(--space-1) 0 0;
  padding: 0 6px;
  color: var(--faint);
  font-size: var(--text-xs);
}

.facts .config {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.facts .problem {
  color: var(--problem);
  font-weight: 500;
}

@media (prefers-reduced-motion: reduce) {
  .segmented button {
    transition: none;
  }
}
</style>
