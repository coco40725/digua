<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';

defineProps<{ findings: readonly GuardFinding[] }>();
const { t } = useI18n();
const state = useReviewContext();

function inspectClass(finding: GuardFinding): void {
  if (finding.classKey !== undefined) state.select({ kind: 'class', id: finding.classKey });
}

function openMap(finding: GuardFinding): void {
  state.locateGuardFinding(finding);
}
</script>

<template>
  <table class="check-table actionable">
    <thead>
      <tr>
        <th scope="col">{{ t('guards.untested.className') }}</th>
        <th scope="col">{{ t('guards.untested.cause') }}</th>
        <td class="narrow" />
      </tr>
    </thead>
    <tbody>
      <tr v-for="finding in findings" :key="finding.id">
        <td>
          <span class="row-title">{{ finding.title }}</span>
          <span class="row-path code">{{ finding.detail }}</span>
        </td>
        <td :data-label="t('guards.untested.cause')">{{ finding.cause }}</td>
        <td class="narrow">
          <div class="row-actions">
            <button type="button" class="row-action" @click="inspectClass(finding)">{{ t('guards.untested.inspect') }}</button>
            <button v-if="finding.unitId" type="button" class="row-action" @click="openMap(finding)">{{ t('guards.list.openMap') }}</button>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped src="./checks-pane.css"></style>
