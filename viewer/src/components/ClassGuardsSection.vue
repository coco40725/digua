<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ classKey: string }>();
const state = useReviewContext();
const { t } = useI18n();
const coverageStats = computed(() => state.guards.value.unitCoverage.get(props.classKey));
const coveringTests = computed(() => coverageStats.value?.tests ?? []);
const classFindings = computed(() => state.guards.value.findingsByClass.get(props.classKey) ?? []);
const guardSummaryCount = computed(() => coveringTests.value.length + classFindings.value.length);
</script>

<template>
  <DetailSection id="class.guards" :title="t('guards.drawer.title')" :count="guardSummaryCount">
    <div class="guard-box">
      <p v-if="coverageStats?.isPassive" class="guard-note">{{ t('guards.drawer.passiveNote') }}</p>
      <p v-else-if="coveringTests.length > 0" class="guard-status covered">{{ t('guards.drawer.coveredBy', { count: coveringTests.length }) }}</p>
      <p v-else class="guard-status uncovered">{{ t('guards.drawer.notCovered') }}</p>
      <p v-if="coverageStats && coverageStats.riskUncovered > 0" class="guard-risk">{{ t('guards.drawer.riskNote') }}</p>
      <h4 v-if="coveringTests.length > 0" class="guard-subtitle">{{ t('guards.drawer.testsHeading') }}</h4>
      <ul v-if="coveringTests.length > 0" class="entries">
        <li v-for="testRef in coveringTests" :key="testRef.key" class="guard-item">
          <span class="guard-item-name">{{ testRef.name }}</span>
          <span v-if="testRef.path" class="code faint">{{ testRef.path }}</span>
        </li>
      </ul>
      <h4 v-if="classFindings.length > 0" class="guard-subtitle">{{ t('guards.drawer.issuesHeading') }}</h4>
      <ul v-if="classFindings.length > 0" class="entries">
        <li v-for="finding in classFindings" :key="finding.id" class="guard-item">
          <span class="guard-pill" :class="finding.severity">{{ t(`guards.status.${finding.severity}`) }}</span>
          <span class="guard-item-name">{{ finding.reason }}</span>
        </li>
      </ul>
    </div>
  </DetailSection>
</template>

<style scoped src="./details.css"></style>
