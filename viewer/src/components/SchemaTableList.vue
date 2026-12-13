<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { filterSchemaSummaries, type SchemaFilter, type SchemaTableSummary } from '../filter/schema-browser';
import { buildSchemaHierarchy, type SchemaHierarchyGroup, type SchemaSubgroup } from '../filter/schema-hierarchy';
import SchemaTableRow from './SchemaTableRow.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

interface FilterChip {
  key: SchemaFilter;
  label: string;
  count: number;
}

const props = defineProps<{ summaries: readonly SchemaTableSummary[]; activeTable?: string }>();
const emit = defineEmits<{ select: [tableName: string] }>();
const state = useReviewContext();
const { t } = useI18n();
const isReview = computed(() => state.mode.value === 'review');
const AUTO_COLLAPSE_THRESHOLD = 20;

const queryText = ref('');
const activeFilter = ref<SchemaFilter>('all');
const openKeys = ref<Set<string>>(new Set());

const usedCount = computed(() => props.summaries.filter((entry) => entry.callers.length > 0).length);
const connectedCount = computed(() => props.summaries.filter((entry) => entry.relationCount > 0).length);
const isolatedCount = computed(() => props.summaries.length - connectedCount.value);
const touchedCount = computed(() => props.summaries.filter((entry) => entry.touched).length);
const filtered = computed(() => filterSchemaSummaries(props.summaries, activeFilter.value, queryText.value));
const groups = computed(() => buildSchemaHierarchy(filtered.value));
const isSearching = computed(() => queryText.value.trim() !== '');
const isMultiGroup = computed(() => groups.value.length > 1 || (groups.value[0]?.subgroups.length ?? 0) > 1);

const chips = computed<FilterChip[]>(() => {
  const filters: FilterChip[] = [{ key: 'all', label: t('details.schemaPane.filterAll'), count: props.summaries.length }];

  if (usedCount.value > 0 && usedCount.value < props.summaries.length) filters.push({ key: 'used', label: t('details.schemaPane.filterUsed'), count: usedCount.value });
  if (connectedCount.value > 0) filters.push({ key: 'connected', label: t('details.schemaPane.filterConnected'), count: connectedCount.value });
  if (isolatedCount.value > 0) filters.push({ key: 'isolated', label: t('details.schemaPane.filterIsolated'), count: isolatedCount.value });
  if (isReview.value && touchedCount.value > 0) filters.push({ key: 'touched', label: t('details.schemaPane.filterTouched'), count: touchedCount.value });

  return filters;
});

function listAllGroupKeys(list: readonly SchemaHierarchyGroup[]): string[] {
  return list.flatMap((group) => [group.key, ...group.subgroups.map((sub) => sub.key)]);
}

function findActiveKeys(list: readonly SchemaHierarchyGroup[], tableName: string | undefined): string[] {
  if (tableName === undefined) return [];

  for (const group of list) {
    if (group.tables.some((entry) => entry.name === tableName)) return [group.key];

    const sub = group.subgroups.find((candidate) => candidate.tables.some((entry) => entry.name === tableName));

    if (sub !== undefined) return [group.key, sub.key];
  }

  return [];
}

watch(groups, (nextGroups) => {
  const activeKeys = findActiveKeys(nextGroups, props.activeTable);

  if (props.summaries.length <= AUTO_COLLAPSE_THRESHOLD) {
    openKeys.value = new Set(listAllGroupKeys(nextGroups));

    return;
  }

  if (activeKeys.length > 0) {
    openKeys.value = new Set([...openKeys.value, ...activeKeys]);
  } else if (openKeys.value.size === 0 && nextGroups[0] !== undefined) {
    const firstSub = nextGroups[0].subgroups[0]?.key;

    openKeys.value = new Set([nextGroups[0].key, ...(firstSub === undefined ? [] : [firstSub])]);
  }
}, { immediate: true });

watch(() => props.activeTable, (tableName) => {
  const keys = findActiveKeys(groups.value, tableName);

  if (keys.length > 0) {
    openKeys.value = new Set([...openKeys.value, ...keys]);
  }
});

function isKeyOpen(key: string): boolean {
  return isSearching.value || !isMultiGroup.value || openKeys.value.has(key);
}

function toggleKey(key: string): void {
  const next = new Set(openKeys.value);

  if (!next.delete(key)) next.add(key);

  openKeys.value = next;
}

function expandAllGroups(): void {
  openKeys.value = new Set(listAllGroupKeys(groups.value));
}

function collapseAllGroups(): void {
  openKeys.value = new Set();
}

const describeToggleIcon = (key: string): UiIconName => (isKeyOpen(key) ? 'chevron-down' : 'chevron-right');
const describeGroupLabel = (group: { label: string; isOther?: boolean }) => (group.isOther ? t('details.schemaPane.groupOther') : group.label);
const listVisibleTables = (key: string, tables: readonly SchemaTableSummary[]) => (isKeyOpen(key) ? tables : []);
const listVisibleSubgroups = (group: SchemaHierarchyGroup): readonly SchemaSubgroup[] => (isKeyOpen(group.key) ? group.subgroups : []);
const selectFilter = (filter: SchemaFilter) => { activeFilter.value = filter; };
const selectTable = (tableName: string) => emit('select', tableName);
</script>

<template>
  <aside class="schema-list" :aria-label="t('details.schemaPane.label')">
    <div class="list-controls">
      <input
        v-model="queryText"
        type="search"
        class="list-search"
        :placeholder="t('details.schemaPane.searchPlaceholder')"
        :aria-label="t('details.schemaPane.searchPlaceholder')"
      />
      <div class="chip-row" role="group" :aria-label="t('details.schemaPane.filterLabel')">
        <button
          v-for="chip in chips"
          :key="chip.key"
          type="button"
          class="chip"
          :class="{ active: activeFilter === chip.key }"
          :aria-pressed="activeFilter === chip.key"
          @click="selectFilter(chip.key)"
        >{{ chip.label }} <span class="chip-count">{{ chip.count }}</span></button>
      </div>
      <div v-if="isMultiGroup && !isSearching" class="bulk-row">
        <button type="button" class="bulk-btn" @click="expandAllGroups">{{ t('details.schemaPane.expandAll') }}</button>
        <button type="button" class="bulk-btn" @click="collapseAllGroups">{{ t('details.schemaPane.collapseAll') }}</button>
      </div>
    </div>
    <div class="list-scroll">
      <p v-if="groups.length === 0" class="empty-note">{{ t('details.schemaPane.noMatches') }}</p>
      <section v-for="group in groups" :key="group.key" class="table-group">
        <button v-if="isMultiGroup" type="button" class="group-toggle" :aria-expanded="isKeyOpen(group.key)" @click="toggleKey(group.key)">
          <UiIcon :name="describeToggleIcon(group.key)" :size="12" />
          <span class="group-title">{{ describeGroupLabel(group) }}</span>
          <span class="group-count">{{ group.total }}</span>
        </button>
        <div v-for="sub in listVisibleSubgroups(group)" :key="sub.key" class="subgroup">
          <button type="button" class="group-toggle" :aria-expanded="isKeyOpen(sub.key)" @click="toggleKey(sub.key)">
            <UiIcon :name="describeToggleIcon(sub.key)" :size="12" />
            <span class="group-title">{{ describeGroupLabel(sub) }}</span>
            <span class="group-count">{{ sub.tables.length }}</span>
          </button>
          <SchemaTableRow
            v-for="entry in listVisibleTables(sub.key, sub.tables)"
            :key="entry.name"
            :entry="entry"
            :active="activeTable === entry.name"
            :touched="isReview && entry.touched"
            @select="selectTable"
          />
        </div>
        <SchemaTableRow
          v-for="entry in listVisibleTables(group.key, group.tables)"
          :key="entry.name"
          :entry="entry"
          :active="activeTable === entry.name"
          :touched="isReview && entry.touched"
          @select="selectTable"
        />
      </section>
    </div>
  </aside>
</template>

<style scoped src="./schema-table-list.css"></style>
