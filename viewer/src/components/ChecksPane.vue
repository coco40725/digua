<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheck, GuardFinding } from '../filter/architecture-guards';
import { useReviewContext } from '../composables/useReviewState';
import ChecksDetailPanel from './ChecksDetailPanel.vue';

const state = useReviewContext();
const { t } = useI18n();
const guards = computed(() => state.guards.value);
const selectedId = ref<string>('cycles');
const selectedCheck = computed<GuardCheck | undefined>(() => guards.value.checks.find((check) => check.id === selectedId.value) ?? guards.value.checks[0]);

const coveragePercent = computed(() => {
  const { tested_class_count: tested, testable_class_count: testable } = guards.value.coverage;

  return testable === 0 ? 0 : Math.round((tested / testable) * 100);
});

const coverageLabel = computed(() => {
  const { tested_class_count: tested, testable_class_count: testable, test_class_count: testCount } = guards.value.coverage;

  return testCount === 0 ? t('guards.summary.noTests') : `${tested} / ${testable} (${coveragePercent.value}%)`;
});

function selectCheck(checkId: string): void {
  selectedId.value = checkId;
}

function describeCheckBadge(check: GuardCheck): string {
  return t(`guards.status.${check.status}`);
}

function locateFinding(finding: GuardFinding): void {
  state.locateGuardFinding(finding);
}

function inspectFinding(finding: GuardFinding): void {
  if (finding.classKey !== undefined) {
    state.select({ kind: 'class', id: finding.classKey });
  }
}
</script>

<template>
  <section class="checks-pane" :aria-label="t('guards.tab')">
    <header class="checks-summary">
      <div class="stat-grid">
        <div class="stat-tile block">
          <span class="stat-label">{{ t('guards.summary.block') }}</span>
          <strong class="stat-value">{{ guards.counts.block }}</strong>
        </div>
        <div class="stat-tile warn">
          <span class="stat-label">{{ t('guards.summary.warn') }}</span>
          <strong class="stat-value">{{ guards.counts.warn }}</strong>
        </div>
        <div class="stat-tile uncovered">
          <span class="stat-label">{{ t('guards.summary.uncovered') }}</span>
          <strong class="stat-value">{{ guards.counts.uncovered }}</strong>
        </div>
        <div class="stat-tile pass">
          <span class="stat-label">{{ t('guards.summary.pass') }}</span>
          <strong class="stat-value">{{ guards.counts.pass }}</strong>
        </div>
        <div class="stat-tile coverage">
          <span class="stat-label">{{ t('guards.summary.testCoverage') }}</span>
          <strong class="stat-value">{{ coverageLabel }}</strong>
        </div>
      </div>
    </header>

    <div class="checks-body">
      <nav class="check-list" :aria-label="t('guards.tab')">
        <button
          v-for="check in guards.checks"
          :key="check.id"
          type="button"
          class="check-row"
          :class="[check.status, { active: selectedCheck?.id === check.id }]"
          @click="selectCheck(check.id)"
        >
          <span class="status-dot" :class="check.status" aria-hidden="true" />
          <span class="check-row-main">
            <span class="check-row-title">{{ t(check.titleKey) }}</span>
            <span class="check-row-summary">{{ check.summary }}</span>
          </span>
          <span class="check-row-count" :class="check.status">{{ describeCheckBadge(check) }}</span>
        </button>
      </nav>
      <ChecksDetailPanel v-if="selectedCheck" :check="selectedCheck" @locate="locateFinding" @inspect="inspectFinding" />
    </div>
  </section>
</template>

<style scoped src="./checks-pane.css"></style>
