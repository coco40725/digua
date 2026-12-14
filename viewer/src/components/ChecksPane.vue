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
      <div class="check-tabs" role="tablist" :aria-label="t('guards.tab')">
        <button
          v-for="check in guards.checks"
          :key="check.id"
          type="button"
          role="tab"
          class="check-tab"
          :class="[check.status, { active: selectedCheck?.id === check.id }]"
          :aria-selected="selectedCheck?.id === check.id"
          @click="selectCheck(check.id)"
        >
          <span class="check-tab-head">
            <span class="status-dot" :class="check.status" aria-hidden="true" />
            <span class="check-tab-title">{{ t(check.titleKey) }}</span>
            <span class="check-tab-badge" :class="check.status">{{ describeCheckBadge(check) }}</span>
          </span>
          <span class="check-tab-summary">{{ check.summary }}</span>
        </button>
      </div>
      <div class="stat-tile coverage">
        <span class="stat-label">{{ t('guards.summary.testCoverage') }}</span>
        <strong class="stat-value">{{ coverageLabel }}</strong>
      </div>
    </header>

    <div class="checks-body">
      <ChecksDetailPanel v-if="selectedCheck" :check="selectedCheck" @locate="locateFinding" @inspect="inspectFinding" />
    </div>
  </section>
</template>

<style scoped src="./checks-pane.css"></style>
