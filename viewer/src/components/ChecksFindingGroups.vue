<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardFinding } from '../filter/architecture-guards';
import { groupFindings, countFindings, type FindingGroup } from '../filter/finding-groups';
import { useReviewContext } from '../composables/useReviewState';
import ChecksFindingRow from './ChecksFindingRow.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ checkId: string; findings: GuardFinding[]; searching: boolean }>();
const emit = defineEmits<{ locate: [finding: GuardFinding]; inspect: [finding: GuardFinding] }>();
const state = useReviewContext();
const { t } = useI18n();
const OPEN_ALL_LIMIT = 50;

const groups = computed(() => groupFindings(props.findings));
const isGrouped = computed(() => groups.value.length > 1);
const summary = computed(() => {
  const counts = countFindings(groups.value);
  const base = { count: counts.count, groups: counts.groupCount };

  return props.checkId === 'cycles' ? t('guards.detail.summaryCycles', { ...base, single: counts.singleBreakCount }) : t('guards.detail.summaryGroups', base);
});

const formatGroupKey = (group: FindingGroup) => `${props.checkId}:${group.key}`;

function isGroupOpen(group: FindingGroup, index: number): boolean {
  if (props.searching) return true;

  return state.openFindingGroups.value.get(formatGroupKey(group)) ?? (props.findings.length <= OPEN_ALL_LIMIT || index === 0);
}

function describeGroupIcon(group: FindingGroup, index: number): 'chevron-down' | 'chevron-right' {
  return isGroupOpen(group, index) ? 'chevron-down' : 'chevron-right';
}

function toggleGroup(group: FindingGroup, index: number): void {
  state.markFindingGroupOpen(formatGroupKey(group), !isGroupOpen(group, index));
}

function describeGroupName(group: FindingGroup): string {
  return group.scopeName === '' ? t('guards.detail.rootScope') : group.scopeName;
}

function emitLocate(finding: GuardFinding): void {
  emit('locate', finding);
}

function emitInspect(finding: GuardFinding): void {
  emit('inspect', finding);
}
</script>

<template>
  <p v-if="isGrouped" class="findings-summary">{{ summary }}</p>
  <div v-if="isGrouped" class="finding-groups">
    <section v-for="(group, index) in groups" :key="group.key" class="finding-group">
      <button type="button" class="group-toggle" :aria-expanded="isGroupOpen(group, index)" @click="toggleGroup(group, index)">
        <UiIcon :name="describeGroupIcon(group, index)" :size="12" />
        <span class="group-name code">{{ describeGroupName(group) }}</span>
        <span class="count-chip">{{ group.findings.length }}</span>
      </button>
      <ul v-if="isGroupOpen(group, index)" class="finding-list">
        <ChecksFindingRow v-for="finding in group.findings" :key="finding.id" :finding="finding" @locate="emitLocate" @inspect="emitInspect" />
      </ul>
    </section>
  </div>
  <ul v-else class="finding-list">
    <ChecksFindingRow v-for="finding in groups[0]?.findings ?? []" :key="finding.id" :finding="finding" @locate="emitLocate" @inspect="emitInspect" />
  </ul>
</template>

<style scoped src="./checks-pane.css"></style>
