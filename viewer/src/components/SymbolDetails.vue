<script setup lang="ts">
import { computed } from 'vue';
import { useDetailSections } from '../composables/useDetailSections';
import { useReviewContext } from '../composables/useReviewState';
import { CHANGE_LABELS } from '../lib/labels';
import { buildSymbolDetails, countDiffChanges, describeChangeTag, EXTERNAL_KIND_LABELS, splitDiffLines } from '../lib/symbol-details';
import { isWriteOperation } from '../lib/table-impacts';
import DetailCode from './DetailCode.vue';
import PathCrumbs from './PathCrumbs.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import DocBlock from './DocBlock.vue';

const props = defineProps<{ symbolId: string }>();
const state = useReviewContext();
const sections = useDetailSections();
const details = computed(() => buildSymbolDetails(state.report, state.changes, props.symbolId));
const tags = computed(() => describeChangeTag(details.value.changeKind, details.value.changeKind ? CHANGE_LABELS[details.value.changeKind] : ''));
const diffCount = computed(() => countDiffChanges(splitDiffLines(details.value.diff ?? '')));
</script>

<template>
  <article class="details">
    <DetailHeader :trail="details.trail" :title="details.name" :tags="tags" :summary="details.documentation?.summary" :source-url="details.sourceUrl" />
    <DocBlock v-if="details.documentation" :documentation="details.documentation" scope="symbol" />
    <DetailSection v-if="details.diff" id="symbol.diff" title="這次的 diff" :count="diffCount">
      <template #aside>
        <button type="button" class="wrap-toggle" :aria-pressed="sections.wrapCode.value" title="長的程式碼行要不要折到下一行" @click="sections.toggleWrap()">換行</button>
      </template>
      <DetailCode :text="details.diff" diff />
    </DetailSection>
    <DetailSection v-if="details.accesses.length > 0" id="symbol.tables" title="碰到的資料表" :count="details.accesses.length">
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
    <DetailSection v-if="details.externals.length > 0" id="symbol.externals" title="呼叫的外部服務" :count="details.externals.length">
      <ul class="entries">
        <li v-for="call in details.externals" :key="call.service + call.target" class="entry">
          <p class="entry-head">
            <button class="link" @click="state.select({ kind: 'external', id: call.service })">{{ call.service }}</button>
            <span class="tag">{{ EXTERNAL_KIND_LABELS[call.kind] }}</span>
            <span v-if="call.heuristic" class="tag guess">推測</span>
          </p>
          <DetailCode :text="call.target" />
        </li>
      </ul>
    </DetailSection>
    <DetailSection id="symbol.location" title="位置">
      <dl class="facts">
        <template v-if="details.location">
          <dt>檔案</dt>
          <dd><PathCrumbs :path="details.location.path" :suffix="`:${details.location.start_line}–${details.location.end_line}`" /></dd>
        </template>
        <template v-if="details.route">
          <dt>入口</dt>
          <dd class="code">{{ details.route }}</dd>
        </template>
        <dt>symbol id</dt>
        <dd class="code faint">{{ symbolId }}</dd>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
