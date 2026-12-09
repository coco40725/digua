<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { collectColumnUses } from '../lib/schema-canvas';
import { describeSymbolName, formatSourceUrl, type DetailTag } from '../lib/symbol-details';
import { isWriteOperation } from '../lib/table-impacts';
import DetailCode from './DetailCode.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ table: string }>();
const state = useReviewContext();
const schema = computed(() => state.report.schema?.find((candidate) => candidate.name === props.table));
const use = computed(() => collectColumnUses(state.report).get(props.table));
const accesses = computed(() => (state.report.column_access ?? []).filter((access) => access.table === props.table));
const sourceLabels = { dump: 'CI 給的 schema dump', migration: 'SQL migration', 'ef-core': 'EF Core model' };
const isSingle = computed(() => state.schemaOpen.value && state.schemaFocus.value === props.table);
const tags = computed<DetailTag[]>(() => [...(use.value?.operations ?? [])].map((operation) => ({ label: operation, tone: isWriteOperation(operation) ? 'write' : 'plain' })));
const sourceUrl = computed(() => (schema.value && schema.value.source !== 'dump' ? formatSourceUrl(state.report, { path: schema.value.source_path, start_line: 1, end_line: 1 }) : undefined));
const missing = '沒有這張表的結構：repo 裡找不到 migration、EF Core model，CI 也沒給 schema dump。';

function describeColumnUse(column: string): string {
  if (use.value?.written.has(column)) {
    return '寫入';
  }

  return use.value?.read.has(column) ? '讀取' : '';
}
</script>

<template>
  <article class="details">
    <DetailHeader :trail="['資料表']" :title="table" :tags="tags" :summary="schema ? undefined : missing" :source-url="sourceUrl">
      <template #actions>
        <button v-if="!isSingle" type="button" @click="state.openSchema(table)">只看關聯</button>
        <button type="button" @click="state.openSchema()">全部的表</button>
      </template>
    </DetailHeader>
    <DetailSection v-if="schema" id="table.columns" title="欄位" :count="schema.columns.length">
      <table class="grid-table">
        <tr v-for="column in schema.columns" :key="column.name">
          <td class="code name">{{ column.name }}<span v-if="column.primary_key" class="tag key">PK</span></td>
          <td class="code muted-code">{{ column.type }}{{ column.nullable ? '?' : '' }}</td>
          <td class="use" :class="{ write: use?.written.has(column.name) }">{{ describeColumnUse(column.name) }}</td>
        </tr>
      </table>
    </DetailSection>
    <DetailSection v-if="accesses.length > 0" id="table.accesses" title="這次 MR 碰到它的地方" :count="accesses.length">
      <ul class="entries">
        <li v-for="(access, index) in accesses" :key="index" class="entry">
          <p class="entry-head">
            <button class="link" @click="state.select({ kind: 'symbol', id: access.from })">{{ describeSymbolName(state.report, access.from) }}</button>
            <span class="tag" :class="{ write: isWriteOperation(access.operation) }">{{ access.operation }}</span>
          </p>
          <DetailCode :text="access.sql" language="sql" />
        </li>
      </ul>
    </DetailSection>
    <DetailSection v-if="schema && schema.indexes.length > 0" id="table.indexes" title="Index" :count="schema.indexes.length">
      <table class="grid-table">
        <tr v-for="index in schema.indexes" :key="index.name">
          <td class="code name">{{ index.name }}</td>
          <td class="code muted-code">{{ index.columns.join(', ') }}</td>
          <td class="use">{{ index.unique ? '唯一' : '' }}</td>
        </tr>
      </table>
    </DetailSection>
    <DetailSection v-if="schema && schema.foreign_keys.length > 0" id="table.foreign-keys" title="外鍵" :count="schema.foreign_keys.length" closed>
      <ul class="entries">
        <li v-for="key in schema.foreign_keys" :key="key.table + key.columns.join()" class="entry-head">
          <span class="code">{{ key.columns.join(', ') }}</span>
          <span class="arrow" aria-hidden="true">→</span>
          <button class="link" @click="state.openSchema(key.table)">{{ key.table }}</button>
          <span class="code faint">{{ key.references.join(', ') }}</span>
        </li>
      </ul>
    </DetailSection>
    <DetailSection v-if="schema" id="table.source" title="結構來源">
      <dl class="facts">
        <dt>來源</dt>
        <dd>{{ sourceLabels[schema.source] }}</dd>
        <dt>檔案</dt>
        <dd>{{ schema.source_path }}</dd>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
