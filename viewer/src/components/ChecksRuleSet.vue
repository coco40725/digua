<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { BoundaryRuleSet } from '../filter/boundary-rules';
import { filterRuleGroups } from '../filter/rule-groups';
import ChecksFoldout from './ChecksFoldout.vue';
import ChecksRuleRows from './ChecksRuleRows.vue';

const props = defineProps<{ ruleSet: BoundaryRuleSet }>();
const { t } = useI18n();
const query = ref('');
const openNames = ref<ReadonlySet<string>>(new Set());
const isGrouped = computed(() => props.ruleSet.groups.length > 1);
const isSearching = computed(() => query.value.trim() !== '');
const groups = computed(() => filterRuleGroups(props.ruleSet.groups, query.value).map((group) => ({
  ...group,
  title: group.name || t('guards.boundaries.otherRules'),
  meta: t('guards.list.ruleCount', { count: group.ruleRows.length }, group.ruleRows.length),
  open: isSearching.value || openNames.value.has(group.name),
})));

function markGroup(name: string, open: boolean): void {
  const next = new Set(openNames.value);

  if (open) next.add(name);
  else next.delete(name);
  openNames.value = next;
}
</script>

<template>
  <section class="rule-set">
    <div class="rule-set-head">
      <span class="rule-set-title" :class="{ code: ruleSet.isFile }">{{ ruleSet.title }}</span>
      <span class="rule-set-count">{{ t('guards.list.ruleCount', { count: ruleSet.ruleCount }, ruleSet.ruleCount) }}</span>
      <input v-if="isGrouped" v-model="query" type="search" class="check-search" :placeholder="t('guards.boundaries.search')" :aria-label="t('guards.boundaries.search')" autocomplete="off" spellcheck="false">
    </div>
    <p v-if="groups.length === 0" class="note">{{ t('guards.list.noMatch') }}</p>
    <template v-for="group in groups" :key="group.name">
      <ChecksFoldout v-if="isGrouped" :title="group.title" :meta="group.meta" :open="group.open" @update:open="markGroup(group.name, $event)">
        <p v-if="group.sharedNote" class="note shared">{{ t('guards.boundaries.sharedNote', { note: group.sharedNote }) }}</p>
        <ChecksRuleRows :rule-rows="group.ruleRows" />
      </ChecksFoldout>
      <template v-else>
        <p v-if="group.sharedNote" class="note shared">{{ t('guards.boundaries.sharedNote', { note: group.sharedNote }) }}</p>
        <ChecksRuleRows :rule-rows="group.ruleRows" />
      </template>
    </template>
  </section>
</template>

<style scoped src="./checks-pane.css"></style>
<style scoped>
.rule-set + .rule-set {
  margin-top: var(--space-5);
}

.rule-set-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--border-strong);
}

.rule-set-title {
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.rule-set-count {
  color: var(--muted);
  font-size: var(--text-sm);
}

.rule-set-head .check-search {
  margin: 0 0 0 auto;
}

.note.shared {
  margin: 0 0 var(--space-2);
}
</style>
