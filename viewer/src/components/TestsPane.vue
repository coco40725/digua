<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { TestFeature, TestSide } from '../filter/test-catalog';
import { countExamples, countRules } from '../filter/test-search';
import BreakableText from './BreakableText.vue';
import MatchedText from './MatchedText.vue';
import TestRuleItem from './TestRuleItem.vue';

const RULE_STEP = 60;
const SIDES: readonly TestSide[] = ['backend', 'frontend', 'both'];

const { tests } = useReviewContext();
const { t } = useI18n();
const { query, isPlain, isSearching, activeFeature, shownFeatures } = tests;
const pane = ref<HTMLElement>();
const ruleLimit = ref(RULE_STEP);
const hasFilter = computed(() => tests.side.value !== undefined || tests.level.value !== undefined);
const totalRules = computed(() => countRules(shownFeatures.value));
const hiddenStep = computed(() => Math.min(RULE_STEP, totalRules.value - ruleLimit.value));
const emptyTitle = computed(() => (isSearching.value ? t('tests.emptyQuery', { query: query.value.trim() }) : t('tests.emptyFilter')));
const emptyHint = computed(() => (hasFilter.value ? t('tests.emptyHintFilter') : t('tests.emptyHint')));
const otherLabel = computed(() => t(tests.showUnruled.value ? 'tests.foundInRules' : 'tests.foundInUnruled', { count: tests.otherCount.value }, tests.otherCount.value));
const hasOtherMatches = computed(() => isSearching.value && tests.hasRules.value && tests.otherCount.value > 0);
const resultSummary = computed(() => {
  const features = shownFeatures.value.length;
  const places = isPlain.value ? t('tests.places', { count: features }, features) : t('tests.features', { count: features }, features);

  return t(isPlain.value ? 'tests.foundGroups' : 'tests.foundRules', { count: totalRules.value, features: places }, totalRules.value);
});
const sideSections = computed(() => {
  const rules = activeFeature.value?.rules ?? [];

  return SIDES.map((side) => ({ side, rules: rules.filter((rule) => rule.examples[0]?.side === side) })).filter((section) => section.rules.length > 0);
});
const resultFeatures = computed(() => {
  let remaining = ruleLimit.value;

  return shownFeatures.value.flatMap((feature) => {
    const rules = feature.rules.slice(0, Math.max(remaining, 0));

    remaining -= rules.length;

    return rules.length === 0 ? [] : [{ ...feature, rules }];
  });
});

watch([query, isPlain, activeFeature], () => {
  ruleLimit.value = RULE_STEP;
  pane.value?.scrollTo({ top: 0 });
});

function describeFeature(feature: TestFeature): string {
  const rules = countRules([feature]);
  const examples = countExamples([feature]);

  if (isPlain.value) return t('tests.testCount', { count: examples }, examples);

  return t('tests.summary', { first: t('tests.ruleCount', { count: rules }, rules), second: t('tests.exampleCount', { count: examples }, examples) });
}

function showMoreRules(): void {
  ruleLimit.value += RULE_STEP;
}
</script>

<template>
  <section ref="pane" class="tests-pane" :class="{ plain: isPlain }" :aria-label="t('tests.tab')">
    <div v-if="shownFeatures.length === 0" class="page">
      <h2>{{ emptyTitle }}</h2>
      <p class="note">{{ emptyHint }}</p>
      <button v-if="hasFilter" type="button" class="action" @click="tests.removeFilter">{{ t('tests.clearFilter') }}</button>
      <button v-if="hasOtherMatches" type="button" class="action" @click="tests.toggleUnruled">{{ otherLabel }}</button>
    </div>
    <div v-else-if="activeFeature" class="page">
      <h2 class="feature-title"><BreakableText :text="activeFeature.title" /></h2>
      <p class="note">{{ describeFeature(activeFeature) }}</p>
      <template v-for="section in sideSections" :key="section.side">
        <h3>{{ t(`tests.side.${section.side}`) }} <span class="count">{{ section.rules.length }}</span></h3>
        <TestRuleItem v-for="rule in section.rules" :key="rule.key" :rule="rule" />
      </template>
      <p class="foot">{{ t('tests.writtenOnly') }}</p>
    </div>
    <div v-else class="page">
      <h2>{{ t('tests.found', { query: query.trim() }) }}</h2>
      <p class="note">{{ resultSummary }}</p>
      <template v-for="feature in resultFeatures" :key="feature.key">
        <h3><button type="button" class="feature-link" @click="tests.openFeature(feature.key)"><MatchedText :text="feature.title" :query="query" /></button></h3>
        <TestRuleItem v-for="rule in feature.rules" :key="rule.key" :rule="rule" show-side />
      </template>
      <button v-if="hiddenStep > 0" type="button" class="action" @click="showMoreRules">{{ t('tests.showMore', { count: hiddenStep }) }}</button>
      <p class="foot">{{ t('tests.sameWords') }}</p>
      <button v-if="hasOtherMatches" type="button" class="action" @click="tests.toggleUnruled">{{ otherLabel }}</button>
    </div>
  </section>
</template>

<style scoped src="./tests-pane.css"></style>
