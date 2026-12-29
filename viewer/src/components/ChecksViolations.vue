<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import { describeScope } from '../filter/finding-groups';

defineProps<{ findings: readonly GuardFinding[] }>();
const { t } = useI18n();
const state = useReviewContext();

function openMap(finding: GuardFinding): void {
  state.locateGuardFinding(finding);
}
</script>

<template>
  <h3>{{ t('guards.boundaries.violationsHeading') }}</h3>
  <table class="check-table actionable">
    <thead>
      <tr>
        <th scope="col">{{ t('guards.boundaries.line') }}</th>
        <th scope="col">{{ t('guards.boundaries.brokenRules') }}</th>
        <td class="narrow" />
      </tr>
    </thead>
    <tbody>
      <tr v-for="finding in findings" :key="finding.id">
        <td>
          <span class="row-title">{{ finding.title }}</span>
          <span class="row-path code">{{ describeScope(finding) }}</span>
        </td>
        <td class="code" :data-label="t('guards.boundaries.brokenRules')">{{ finding.cause }}</td>
        <td class="narrow"><button type="button" class="row-action" @click="openMap(finding)">{{ t('guards.list.openMap') }}</button></td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped src="./checks-pane.css"></style>
