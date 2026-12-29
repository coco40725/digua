<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import ChecksRuleSet from './ChecksRuleSet.vue';
import ChecksRuleRows from './ChecksRuleRows.vue';
import ChecksSourceList from './ChecksSourceList.vue';
import ChecksSupport from './ChecksSupport.vue';
import ChecksViolations from './ChecksViolations.vue';

defineProps<{ findings: readonly GuardFinding[] }>();
const { t } = useI18n();
const state = useReviewContext();
const boundaries = computed(() => state.guards.value.boundaries);
const hasRules = computed(() => boundaries.value.rules.length > 0);
const skippedRules = computed(() => boundaries.value.skippedRules);
const unreadableRows = computed(() => boundaries.value.unreadableConfigs.map((config) => ({ names: [config.path], note: config.reason ?? '' })));
</script>

<template>
  <p v-if="hasRules" class="note">{{ t('guards.boundaries.note') }}</p>
  <p v-if="skippedRules.length > 0" class="note">{{ t('guards.boundaries.skipped', { count: skippedRules.length }, skippedRules.length) }}<template v-for="(name, index) in skippedRules" :key="name"><template v-if="index > 0">{{ t('guards.list.separator') }}</template><code class="inline-code">{{ name }}</code></template></p>
  <ChecksViolations v-if="findings.length > 0" :findings="findings" />
  <template v-if="unreadableRows.length > 0">
    <h3>{{ t('guards.boundaries.unreadableHeading') }}</h3>
    <ChecksRuleRows :rule-rows="unreadableRows" />
  </template>
  <template v-if="hasRules">
    <table class="check-table">
      <thead>
        <tr>
          <td />
          <th scope="col">{{ t('guards.boundaries.guarded') }}</th>
          <th scope="col">{{ t('guards.boundaries.unguarded') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in boundaries.lines" :key="line.region">
          <th scope="row">{{ t(`guards.region.${line.region}`) }}</th>
          <td>{{ line.guarded.toLocaleString() }}</td>
          <td>{{ line.unguarded.toLocaleString() }}</td>
        </tr>
      </tbody>
    </table>
    <button type="button" class="map-button" @click="state.openBoundaryMap">{{ t('guards.boundaries.openMap') }}</button>
    <h3>{{ t('guards.boundaries.rulesHeading') }}</h3>
    <ChecksRuleSet v-for="ruleSet in boundaries.ruleSets" :key="ruleSet.key" :rule-set="ruleSet" />
  </template>
  <template v-if="boundaries.unreadSources.length > 0">
    <h3>{{ t('guards.boundaries.unreadHeading') }}</h3>
    <p class="note">{{ t('guards.boundaries.unreadNote') }}</p>
    <ChecksSourceList :sources="boundaries.unreadSources" />
  </template>
  <ChecksSupport topic="boundaries" />
</template>

<style scoped src="./checks-pane.css"></style>
