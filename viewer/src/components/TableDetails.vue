<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { collectColumnUses } from '../layout/schema-canvas';
import { describeSymbolName, formatSourceUrl, type DetailTag } from '../view-data/symbol-details';
import { isWriteOperation } from '../view-data/table-impacts';
import { findSchemaTable } from '../view-data/schema-tables';
import DetailCode from './DetailCode.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ table: string }>();
const state = useReviewContext();
const { t } = useI18n();
const schema = computed(() => findSchemaTable(state.report.schema, props.table));
const use = computed(() => collectColumnUses(state.report).get(props.table));
const accesses = computed(() => (state.report.column_access ?? []).filter((access) => access.table === props.table));
const accessesTitle = computed(() => t(state.mode.value === 'architecture' ? 'details.table.accessesArchitecture' : 'details.table.accesses'));
const sourceLabels = { dump: t('details.table.sourceDump'), migration: 'SQL migration', 'ef-core': 'EF Core model', 'entity-attribute': t('details.table.sourceEntityAttribute'), 'sql-only': t('details.table.sourceSqlOnly') };
const canFocusOnly = computed(() => state.mode.value === 'architecture' && !(state.traceStarts.value.size === 1 && state.traceStarts.value.has(`table:${props.table}`)));
const tags = computed<DetailTag[]>(() => [...(use.value?.operations ?? [])].map((operation) => ({ label: operation, tone: isWriteOperation(operation) ? 'write' : 'plain' })));
const hasSourceFile = computed(() => (schema.value?.source_path ?? '') !== '');
const sourceUrl = computed(() => (schema.value && hasSourceFile.value && schema.value.source !== 'dump' ? formatSourceUrl(state.report, { path: schema.value.source_path, start_line: 1, end_line: 1 }) : undefined));
const missing = t('details.table.missing');

function describeColumnUse(column: string): string {
  if (use.value?.written.has(column)) {
    return t('details.shared.write');
  }

  return use.value?.read.has(column) ? t('details.shared.read') : '';
}

const sqlOnly = t('details.table.sqlOnly');
const missingSummary = computed(() => {
  if (!schema.value) {
    return missing;
  }

  return schema.value.source === 'sql-only' ? sqlOnly : undefined;
});
const formatColumnType = (column: { type: string; nullable: boolean }) => (column.nullable ? `${column.type}?` : column.type);
const describeIndexUse = (index: { unique: boolean }) => (index.unique ? t('details.table.unique') : '');

function openTableSchema(): void {
  state.openSchema(props.table);
}

function openTableInFocus(): void {
  state.openFocusOnly(`table:${props.table}`);
}
</script>

<template>
  <article class="details">
    <DetailHeader :trail="[t('canvas.tag.table')]" :title="table" :tags="tags" :summary="missingSummary" :source-url="sourceUrl">
      <template #actions>
        <button type="button" @click="openTableSchema">{{ t('details.table.openSchema') }}</button>
        <button v-if="canFocusOnly" type="button" @click="openTableInFocus">{{ t('details.schemaPane.openInFocus') }}</button>
      </template>
    </DetailHeader>
    <DetailSection v-if="schema" id="table.columns" :title="t('details.table.columns')" :count="schema.columns.length">
      <table class="grid-table">
        <tr v-for="column in schema.columns" :key="column.name">
          <td class="code name">{{ column.name }}<span v-if="column.primary_key" class="tag key">PK</span></td>
          <td class="code muted-code">{{ formatColumnType(column) }}</td>
          <td class="use" :class="{ write: use?.written.has(column.name) }">{{ describeColumnUse(column.name) }}</td>
        </tr>
      </table>
    </DetailSection>
    <DetailSection v-if="accesses.length > 0" id="table.accesses" :title="accessesTitle" :count="accesses.length">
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
          <td class="use">{{ describeIndexUse(index) }}</td>
        </tr>
      </table>
    </DetailSection>
    <DetailSection v-if="schema && schema.foreign_keys.length > 0" id="table.foreign-keys" :title="t('details.table.foreignKeys')" :count="schema.foreign_keys.length" closed>
      <ul class="entries">
        <li v-for="key in schema.foreign_keys" :key="key.table + key.columns.join()" class="entry-head">
          <span class="code">{{ key.columns.join(', ') }}</span>
          <UiIcon class="arrow" name="arrow-right" :size="12" />
          <button class="link" @click="state.openSchema(key.table)">{{ key.table }}</button>
          <span class="code faint">{{ key.references.join(', ') }}</span>
        </li>
      </ul>
    </DetailSection>
    <DetailSection v-if="schema" id="table.source" :title="t('details.table.schemaSource')">
      <dl class="facts">
        <dt>{{ t('details.table.source') }}</dt>
        <dd>{{ sourceLabels[schema.source] }}</dd>
        <template v-if="hasSourceFile">
          <dt>{{ t('details.shared.file') }}</dt>
          <dd>{{ schema.source_path }}</dd>
        </template>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
