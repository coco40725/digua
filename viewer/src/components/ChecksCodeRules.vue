<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import ChecksCodeRuleTable from './ChecksCodeRuleTable.vue';
import ChecksFoldout from './ChecksFoldout.vue';
import ChecksRuleRows from './ChecksRuleRows.vue';
import ChecksSourceList from './ChecksSourceList.vue';
import ChecksSupport from './ChecksSupport.vue';

const { t } = useI18n();
const state = useReviewContext();
const codeRules = computed(() => state.guards.value.codeRules);
const severityNotes = computed(() => codeRules.value.regions.map((region) => region.severityNote).filter((note) => note !== ''));
const sections = computed(() => [
  ...codeRules.value.hints.map(({ region, ruleRows }) => ({ key: `hints:${region}`, title: t('guards.codeRules.hints', { region: t(`guards.region.${region}`) }), meta: undefined, ruleRows })),
  ...codeRules.value.regions.flatMap(({ region, configs, exemptions }) => [
    { key: `configs:${region}`, title: t('guards.codeRules.configs', { region: t(`guards.region.${region}`) }), meta: t('guards.codeRules.configCount', { count: configs.length }, configs.length), ruleRows: configs },
    { key: `exemptions:${region}`, title: t('guards.codeRules.exemptions', { region: t(`guards.region.${region}`) }), meta: t('guards.codeRules.exemptionCount', { count: exemptions.length }, exemptions.length), ruleRows: exemptions },
  ]),
].filter((section) => section.ruleRows.length > 0));
</script>

<template>
  <p class="note">{{ t('guards.codeRules.note') }}</p>
  <ChecksCodeRuleTable v-if="codeRules.tableRows.length > 0" :table-rows="codeRules.tableRows" />
  <p v-for="note in severityNotes" :key="note" class="note">{{ note }}</p>
  <ChecksFoldout v-for="section in sections" :key="section.key" :title="section.title" :meta="section.meta">
    <ChecksRuleRows :rule-rows="section.ruleRows" />
  </ChecksFoldout>
  <template v-if="codeRules.frameworkSources.length > 0">
    <h3>{{ t('guards.codeRules.frameworkHeading') }}</h3>
    <ChecksSourceList :sources="codeRules.frameworkSources" />
  </template>
  <template v-if="codeRules.architectureTests.length > 0">
    <h3>{{ t('guards.codeRules.testsHeading') }}</h3>
    <p class="note">{{ t('guards.codeRules.testsNote') }}</p>
    <ChecksSourceList :sources="codeRules.architectureTests" />
  </template>
  <ChecksSupport topic="codeRules" />
</template>

<style scoped src="./checks-pane.css"></style>
