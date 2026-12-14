<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheck } from '../filter/architecture-guards';
import { buildCheckNav } from '../filter/check-nav';
import { useReviewContext } from '../composables/useReviewState';
import UiIcon from './UiIcon.vue';

const state = useReviewContext();
const { t } = useI18n();
const nav = computed(() => buildCheckNav(state.guards.value.checks));
const passedToggled = ref(false);
const isPassedSelected = computed(() => nav.value.passed.some((check) => check.id === state.selectedCheckId.value));
const passedOpen = computed(() => passedToggled.value || isPassedSelected.value);
const passedIcon = computed(() => (passedOpen.value ? 'chevron-down' : 'chevron-right'));

const coverageLabel = computed(() => {
  const { tested_class_count: tested, testable_class_count: testable, test_class_count: testCount } = state.guards.value.coverage;
  const percent = testable === 0 ? 0 : Math.round((tested / testable) * 100);

  return testCount === 0 ? t('guards.summary.noTests') : `${tested} / ${testable}（${percent}%）`;
});

function selectCheck(check: GuardCheck): void {
  state.selectCheck(check.id);
}

function togglePassed(): void {
  passedToggled.value = !passedOpen.value;
}

function describeCurrent(check: GuardCheck): 'page' | undefined {
  return check.id === state.selectedCheckId.value ? 'page' : undefined;
}
</script>

<template>
  <nav class="checks-sidebar" :aria-label="t('guards.tab')">
    <div class="check-scroll">
      <section v-for="group in nav.groups" :key="group.category" class="check-group">
        <h3 class="group-title">{{ t(`guards.category.${group.category}`) }}</h3>
        <button v-for="check in group.checks" :key="check.id" type="button" class="check-row" :class="{ active: describeCurrent(check) }" :aria-current="describeCurrent(check)" @click="selectCheck(check)">
          <span class="status-dot" :class="check.status" aria-hidden="true" />
          <span class="check-name">{{ t(check.titleKey) }}</span>
          <span class="check-status" :class="check.status">{{ t(`guards.status.${check.status}`) }}</span>
          <span v-if="check.findings.length > 0" class="check-count">{{ check.findings.length }}</span>
        </button>
      </section>
      <section v-if="nav.passed.length > 0" class="check-group">
        <button type="button" class="passed-toggle" :aria-expanded="passedOpen" @click="togglePassed">
          <UiIcon :name="passedIcon" :size="12" />
          <span class="status-dot pass" aria-hidden="true" />
          {{ t('guards.nav.passed', { count: nav.passed.length }) }}
        </button>
        <template v-if="passedOpen">
          <button v-for="check in nav.passed" :key="check.id" type="button" class="check-row" :class="{ active: describeCurrent(check) }" :aria-current="describeCurrent(check)" @click="selectCheck(check)">
            <span class="status-dot pass" aria-hidden="true" />
            <span class="check-name">{{ t(check.titleKey) }}</span>
            <span class="check-status pass">{{ t('guards.status.pass') }}</span>
          </button>
        </template>
      </section>
    </div>
    <div class="coverage-tile">
      <span class="coverage-label">{{ t('guards.summary.testCoverage') }}</span>
      <strong class="coverage-value">{{ coverageLabel }}</strong>
    </div>
  </nav>
</template>

<style scoped>
.checks-sidebar {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.check-scroll {
  flex: 1 1 auto;
  overflow: auto;
  padding: var(--space-2) var(--space-2) var(--space-4);
}

.check-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: var(--space-3);
}

.group-title {
  margin: 0 0 4px;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  background: var(--subtle);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.check-row,
.passed-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-strong);
  font: inherit;
  font-size: var(--text-xs);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.passed-toggle {
  color: var(--muted);
  font-weight: 600;
}

.check-row:hover,
.passed-toggle:hover {
  background: var(--card-hover);
}

.check-row.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.check-row:focus-visible,
.passed-toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.status-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.status-dot.block { background: var(--write); }
.status-dot.warn { background: var(--change); }
.status-dot.pass { background: var(--added); }
.status-dot.uncovered { background: var(--muted); }

.check-name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.check-status {
  flex: none;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}

.check-status.block { color: var(--write); }
.check-status.warn { color: var(--change); }
.check-status.pass { color: var(--added); }

.check-count {
  flex: none;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--subtle);
  color: var(--muted);
  font-size: 11px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
}

.coverage-tile {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-3);
  border-top: 1px solid var(--border);
}

.coverage-label {
  color: var(--muted);
  font-size: var(--text-xs);
}

.coverage-value {
  color: var(--accent);
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
}
</style>
