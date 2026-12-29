<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { formatSourceUrl } from '../view-data/symbol-details';
import { findTestCase, listUsedClasses } from '../view-data/test-details';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import PathCrumbs from './PathCrumbs.vue';
import SourcePreview from './SourcePreview.vue';

const props = defineProps<{ testId: string }>();
const state = useReviewContext();
const { t } = useI18n();
const testCase = computed(() => findTestCase(state.report, props.testId));
const placement = computed(() => [...state.tests.catalog.value.ruled, ...state.tests.catalog.value.plain]
  .flatMap((feature) => feature.rules.map((rule) => ({ feature, rule })))
  .find(({ rule }) => rule.examples.some((example) => example.id === props.testId)));
const trail = computed(() => [placement.value?.feature.title, placement.value?.rule.name].filter((part) => part !== undefined && part !== '') as string[]);
const sourceUrl = computed(() => testCase.value && formatSourceUrl(state.report, testCase.value.location));
const usedClasses = computed(() => (testCase.value === undefined ? [] : listUsedClasses(state.report, testCase.value)));
const proofSteps = computed(() => [...(testCase.value?.proof?.steps ?? []), ...(testCase.value?.proof === undefined ? [] : [testCase.value.proof.target])]);
const levelHint = computed(() => {
  const level = testCase.value?.level ?? 'unknown';

  return level === 'unknown' && proofSteps.value.length === 0 ? t('tests.levelHint.unknownPlain') : t(`tests.levelHint.${level}`);
});
const tags = computed(() => (testCase.value?.skipped === undefined ? [] : [{ label: describeSkip(testCase.value.skipped), tone: 'plain' as const }]));

function describeSkip(reason: string): string {
  return reason === '' ? t('tests.skipped') : t('tests.skippedBecause', { reason });
}

function openClass(key: string): void {
  state.select({ kind: 'class', id: key });
}
</script>

<template>
  <article v-if="testCase" class="details">
    <DetailHeader :trail="trail" :title="testCase.name" :tags="tags" :source-url="sourceUrl" />
    <DetailSection id="test.kind" :title="t('tests.kind')" :count="t(`tests.level.${testCase.level}`)">
      <p class="hint">{{ levelHint }}</p>
      <ol v-if="proofSteps.length > 0" class="steps">
        <li v-for="(step, index) in proofSteps" :key="index" class="code">{{ step }}</li>
      </ol>
    </DetailSection>
    <SourcePreview section-id="test.source" :path="testCase.location.path" :start-line="testCase.location.start_line" :end-line="testCase.location.end_line" />
    <DetailSection v-if="usedClasses.length > 0" id="test.uses" :title="t('tests.uses')" :count="usedClasses.length">
      <ul class="entries uses">
        <li v-for="entry in usedClasses" :key="entry.key"><button type="button" class="link" @click="openClass(entry.key)">{{ entry.name }}</button></li>
      </ul>
    </DetailSection>
    <DetailSection id="test.location" :title="t('details.shared.location')">
      <PathCrumbs :path="testCase.location.path" :suffix="`:${testCase.location.start_line}–${testCase.location.end_line}`" />
    </DetailSection>
  </article>
  <p v-else class="missing">{{ t('tests.missing') }}</p>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.hint {
  margin: 0;
  color: var(--text);
}

.steps {
  margin: var(--space-2) 0 0;
  padding-left: 24px;
  color: var(--text);
}

.steps li {
  padding: 2px 0;
  font-size: var(--code-size);
  overflow-wrap: anywhere;
}

.steps li::marker {
  color: var(--muted);
}

.uses {
  gap: var(--space-1);
}

.missing {
  padding: var(--space-4);
  color: var(--muted);
}
</style>
