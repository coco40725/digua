<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { groupExternalCalls, resolveExternalSubject, type ExternalAccessFilter, type ExternalTargetItem } from '../filter/external-groups';
import { describeSymbolName, EXTERNAL_KIND_LABELS, type DetailTag } from '../view-data/symbol-details';
import DetailCode from './DetailCode.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ service: string }>();
const state = useReviewContext();
const { t } = useI18n();
const SEARCH_THRESHOLD = 4;

const queryText = ref('');
const activeFilter = ref<ExternalAccessFilter>('all');

watch(() => props.service, () => {
  queryText.value = '';
  activeFilter.value = 'all';
});

const subject = computed(() => resolveExternalSubject(state.report, props.service));
const allSections = computed(() => groupExternalCalls(subject.value.calls, 'all', ''));
const sections = computed(() => groupExternalCalls(subject.value.calls, activeFilter.value, queryText.value));
const totalTargets = computed(() => allSections.value.reduce((sum, section) => sum + section.targets.length, 0));
const showControls = computed(() => totalTargets.value >= SEARCH_THRESHOLD);
const hasMultipleServices = computed(() => sections.value.length > 1);
const isCacheOnly = computed(() => subject.value.kinds.length === 1 && subject.value.kinds[0] === 'cache');

const trail = computed(() => [t('details.external.trail'), ...subject.value.kinds.map((kind) => EXTERNAL_KIND_LABELS[kind])]);
const tags = computed<DetailTag[]>(() => (subject.value.heuristic ? [{ label: t('details.shared.inferred'), tone: 'guess', hint: t('details.external.inferredHint') }] : []));
const summary = computed(() => (subject.value.heuristic ? t('details.external.summaryInferred') : t('details.external.summaryTraced')));
const sectionTitle = computed(() => t(isCacheOnly.value ? 'details.external.keysTitle' : 'details.external.endpointsTitle'));
const searchPlaceholder = computed(() => t(isCacheOnly.value ? 'details.external.searchKeys' : 'details.external.searchEndpoints'));

function describeSectionTitle(serviceName: string): string {
  return hasMultipleServices.value ? serviceName : sectionTitle.value;
}

const filters: readonly { key: ExternalAccessFilter; labelKey: string }[] = [
  { key: 'all', labelKey: 'details.external.filterAll' },
  { key: 'write', labelKey: 'details.external.filterWrite' },
  { key: 'read', labelKey: 'details.external.filterRead' },
];

function selectFilter(filter: ExternalAccessFilter): void {
  activeFilter.value = filter;
}

function openCaller(symbolId: string): void {
  state.select({ kind: 'symbol', id: symbolId });
}

function describeAccessTag(item: ExternalTargetItem): string {
  if (item.writeCount > 0 && item.readCount > 0) return t('details.external.readWriteCount', { read: item.readCount, write: item.writeCount });
  if (item.writeCount > 0) return t('details.external.writeCount', { count: item.writeCount });
  if (item.readCount > 0) return t('details.external.readCount', { count: item.readCount });

  return t('details.external.callCount', { count: item.callers.length });
}
</script>

<template>
  <article class="details">
    <DetailHeader :trail="trail" :title="subject.title" :tags="tags" :summary="summary" />
    <div v-if="showControls" class="ext-controls">
      <input
        v-model="queryText"
        type="search"
        class="ext-search"
        :placeholder="searchPlaceholder"
        :aria-label="searchPlaceholder"
      />
      <div class="ext-chips" role="group" :aria-label="t('details.external.filterLabel')">
        <button
          v-for="filter in filters"
          :key="filter.key"
          type="button"
          class="ext-chip"
          :class="{ active: activeFilter === filter.key }"
          :aria-pressed="activeFilter === filter.key"
          @click="selectFilter(filter.key)"
        >{{ t(filter.labelKey) }}</button>
      </div>
    </div>
    <p v-if="sections.length === 0" class="empty-note">{{ t('details.external.noMatches') }}</p>
    <DetailSection
      v-for="section in sections"
      :key="section.service"
      :id="`external.${section.service}`"
      :title="describeSectionTitle(section.service)"
      :count="section.targets.length"
    >
      <ul class="entries">
        <li v-for="item in section.targets" :key="item.key" class="entry target-entry">
          <div class="target-head">
            <span class="tag" :class="{ write: item.writeCount > 0 }">{{ describeAccessTag(item) }}</span>
            <span v-for="valueType in item.valueTypes" :key="valueType" class="tag code">{{ valueType }}</span>
            <span v-if="item.heuristic" class="tag guess">{{ t('details.shared.inferred') }}</span>
          </div>
          <DetailCode :text="item.label" />
          <div v-for="(caller, index) in item.callers" :key="`${caller.symbolId}:${index}`" class="caller-row">
            <button type="button" class="link caller-btn" @click="openCaller(caller.symbolId)">{{ describeSymbolName(state.report, caller.symbolId) }}</button>
            <span v-if="caller.verb && item.kind === 'cache'" class="caller-verb code">{{ caller.verb }}</span>
          </div>
        </li>
      </ul>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.ext-controls {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
}

.ext-search {
  width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg);
  color: var(--ink-strong);
  font: inherit;
  font-size: var(--text-xs);
}

.ext-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ext-chip {
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: var(--text-xs);
  cursor: pointer;
}

.ext-chip.active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--ink-strong);
}

.target-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.caller-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.caller-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.caller-btn {
  font-size: var(--text-xs);
  text-align: left;
  overflow-wrap: anywhere;
}

.caller-verb {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 11px;
}

.empty-note {
  margin: var(--space-2) 0;
  color: var(--muted);
  font-size: var(--text-sm);
}
</style>
