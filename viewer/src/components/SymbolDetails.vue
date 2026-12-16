<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDetailSections } from '../composables/useDetailSections';
import { useReviewContext } from '../composables/useReviewState';
import { CHANGE_LABELS } from '../view-data/labels';
import { buildSymbolDetails, countDiffChanges, describeChangeTag, EXTERNAL_KIND_LABELS, splitDiffLines } from '../view-data/symbol-details';
import { findClass, findNode } from '../view-data/lookups';
import { isWriteOperation } from '../view-data/table-impacts';
import DetailCode from './DetailCode.vue';
import PathCrumbs from './PathCrumbs.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import DocBlock from './DocBlock.vue';
import SourcePreview from './SourcePreview.vue';

const props = defineProps<{ symbolId: string }>();
const state = useReviewContext();
const { t } = useI18n();
const sections = useDetailSections();
const details = computed(() => buildSymbolDetails(state.report, state.changes, props.symbolId));
const tags = computed(() => describeChangeTag(details.value.changeKind, details.value.changeKind ? CHANGE_LABELS[details.value.changeKind] : ''));
const diffCount = computed(() => countDiffChanges(splitDiffLines(details.value.diff ?? '')));
const fileKey = computed(() => {
  const cardKey = findNode(state.report, props.symbolId)?.card;

  return cardKey !== undefined && findClass(state.report, cardKey) !== undefined ? cardKey : undefined;
});

function openFileDetails(): void {
  if (fileKey.value !== undefined) {
    state.select({ kind: 'class', id: fileKey.value });
  }
}
</script>

<template>
  <article class="details">
    <DetailHeader :trail="details.trail" :title="details.name" :tags="tags" :summary="details.documentation?.summary" :source-url="details.sourceUrl">
      <template v-if="fileKey" #actions>
        <button type="button" @click="openFileDetails">{{ t('details.source.fullFile') }}</button>
      </template>
    </DetailHeader>
    <DocBlock v-if="details.documentation" :documentation="details.documentation" scope="symbol" />
    <DetailSection v-if="details.diff" id="symbol.diff" :title="t('details.symbol.diff')" :count="diffCount">
      <template #aside>
        <button type="button" class="wrap-toggle" :aria-pressed="sections.wrapCode.value" :title="t('details.symbol.wrapTitle')" @click="sections.toggleWrap">{{ t('details.symbol.wrap') }}</button>
      </template>
      <DetailCode :text="details.diff" diff />
    </DetailSection>
    <SourcePreview v-if="details.location" section-id="symbol.source" :path="details.location.path" :start-line="details.location.start_line" :end-line="details.location.end_line" :file-toggle="false" />
    <DetailSection v-if="details.accesses.length > 0" id="symbol.tables" :title="t('details.symbol.tables')" :count="details.accesses.length">
      <ul class="entries">
        <li v-for="(access, index) in details.accesses" :key="index" class="entry">
          <p class="entry-head">
            <button class="link" @click="state.openSchema(access.table)">{{ access.table }}</button>
            <span class="tag" :class="{ write: isWriteOperation(access.operation) }">{{ access.operation }}</span>
          </p>
          <p v-if="access.columns.length > 0" class="columns">
            <span v-for="column in access.columns" :key="column" class="column code" :class="{ write: isWriteOperation(access.operation) }">{{ column }}</span>
          </p>
          <DetailCode :text="access.sql" language="sql" />
        </li>
      </ul>
    </DetailSection>
    <DetailSection v-if="details.externals.length > 0" id="symbol.externals" :title="t('details.symbol.externals')" :count="details.externals.length">
      <ul class="entries">
        <li v-for="call in details.externals" :key="call.service + call.target" class="entry">
          <p class="entry-head">
            <button class="link" @click="state.select({ kind: 'external', id: call.service })">{{ call.service }}</button>
            <span class="tag">{{ EXTERNAL_KIND_LABELS[call.kind] }}</span>
            <span v-if="call.heuristic" class="tag guess">{{ t('details.shared.inferred') }}</span>
          </p>
          <DetailCode :text="call.target" />
        </li>
      </ul>
    </DetailSection>
    <DetailSection id="symbol.location" :title="t('details.shared.location')">
      <dl class="facts">
        <template v-if="details.location">
          <dt>{{ t('details.shared.file') }}</dt>
          <dd><PathCrumbs :path="details.location.path" :suffix="`:${details.location.start_line}–${details.location.end_line}`" /></dd>
        </template>
        <template v-if="details.route">
          <dt>{{ t('details.symbol.entryPoint') }}</dt>
          <dd class="code">{{ details.route }}</dd>
        </template>
        <dt>symbol id</dt>
        <dd class="code faint">{{ symbolId }}</dd>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
