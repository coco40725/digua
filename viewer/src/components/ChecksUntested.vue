<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { GuardFinding } from '../filter/architecture-guards';
import { groupFindings, type FindingGroup } from '../filter/finding-groups';
import ChecksClassTable from './ChecksClassTable.vue';
import ChecksFoldout from './ChecksFoldout.vue';

const props = defineProps<{ findings: readonly GuardFinding[] }>();
const { t } = useI18n();
const state = useReviewContext();
const FLAT_LIMIT = 50;
const SEARCH_MINIMUM = 10;

const query = ref('');
const needle = computed(() => query.value.trim().toLowerCase());
const matches = computed(() => props.findings.filter((finding) => [finding.title, finding.detail, finding.cause].some((text) => text.toLowerCase().includes(needle.value))));
const groups = computed(() => (matches.value.length > FLAT_LIMIT ? groupFindings(matches.value) : []));
const hasTests = computed(() => state.guards.value.coverage.test_class_count > 0);
const total = computed(() => {
  const { tested_class_count: tested, testable_class_count: testable } = state.guards.value.coverage;

  if (!hasTests.value) return props.findings.length === 0 ? '' : t('guards.untested.noTestsNote');

  return testable === 0 ? '' : t('guards.untested.total', { tested: tested.toLocaleString(), testable: testable.toLocaleString(), percent: Math.round((tested / testable) * 100) });
});

function isGroupOpen(group: FindingGroup): boolean {
  return needle.value !== '' || (state.openFindingGroups.value.get(group.key) ?? group === groups.value[0]);
}

function markGroup(group: FindingGroup, open: boolean): void {
  state.markFindingGroupOpen(group.key, open);
}
</script>

<template>
  <p v-if="hasTests" class="note">{{ t('guards.untested.note') }}</p>
  <p v-if="total" class="note">{{ total }}</p>
  <input v-if="findings.length > SEARCH_MINIMUM" v-model="query" type="search" class="check-search" :placeholder="t('guards.untested.search')" :aria-label="t('guards.untested.search')" autocomplete="off" spellcheck="false">
  <p v-if="findings.length > 0 && matches.length === 0" class="note">{{ t('guards.list.noMatch') }}</p>
  <template v-if="groups.length > 0">
    <ChecksFoldout v-for="group in groups" :key="group.key" :title="group.scopeName || t('guards.cycles.rootScope')" :meta="String(group.findings.length)" :open="isGroupOpen(group)" code @update:open="markGroup(group, $event)">
      <ChecksClassTable :findings="group.findings" />
    </ChecksFoldout>
  </template>
  <ChecksClassTable v-else-if="matches.length > 0" :findings="matches" />
</template>

<style scoped src="./checks-pane.css"></style>
