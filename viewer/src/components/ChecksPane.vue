<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheck, GuardFinding } from '../filter/architecture-guards';
import { useReviewContext } from '../composables/useReviewState';
import ChecksDetailPanel from './ChecksDetailPanel.vue';

const state = useReviewContext();
const { t } = useI18n();
const guards = computed(() => state.guards.value);
const selectedCheck = computed<GuardCheck | undefined>(() => guards.value.checks.find((check) => check.id === state.selectedCheckId.value) ?? guards.value.checks[0]);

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
    <div class="checks-body">
      <ChecksDetailPanel v-if="selectedCheck" :check="selectedCheck" @locate="locateFinding" @inspect="inspectFinding" />
    </div>
  </section>
</template>

<style scoped src="./checks-pane.css"></style>
