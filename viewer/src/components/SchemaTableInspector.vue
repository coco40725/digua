<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { SchemaTableCaller, SchemaTableSummary } from '../filter/schema-browser';
import { describeSymbolName, formatSourceUrl } from '../view-data/symbol-details';
import { isWriteOperation } from '../view-data/table-impacts';
import DetailCode from './DetailCode.vue';
import DetailSection from './DetailSection.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ summary: SchemaTableSummary }>();
const emit = defineEmits<{ selectTable: [tableName: string] }>();
const state = useReviewContext();
const { t } = useI18n();

const sourceLabels = {
  dump: t('details.table.sourceDump'),
  migration: 'SQL migration',
  'ef-core': 'EF Core model',
  'entity-attribute': t('details.table.sourceEntityAttribute'),
  'sql-only': t('details.table.sourceSqlOnly'),
};

const accesses = computed(() => (state.report.column_access ?? []).filter((access) => access.table.toLowerCase() === props.summary.name.toLowerCase()));
const accessesTitle = computed(() => t(state.mode.value === 'architecture' ? 'details.table.accessesArchitecture' : 'details.table.accesses'));
const hasSourceFile = computed(() => props.summary.table.source_path !== '');
const sourceUrl = computed(() => (hasSourceFile.value && props.summary.table.source !== 'dump' ? formatSourceUrl(state.report, { path: props.summary.table.source_path, start_line: 1, end_line: 1 }) : undefined));
const fkByColumn = computed(() => {
  const mapped = new Map<string, string>();

  for (const key of props.summary.outgoingFks) {
    key.columns.forEach((column) => mapped.set(column, key.table));
  }

  return mapped;
});

function formatColumnType(column: { type: string; nullable: boolean }): string {
  return column.nullable ? `${column.type}?` : column.type;
}

function describeColumnUse(column: string): string {
  if (props.summary.writtenColumns.has(column)) return t('details.shared.write');

  return props.summary.readColumns.has(column) ? t('details.shared.read') : '';
}

const describeIndexUse = (unique: boolean) => (unique ? t('details.table.unique') : '');
const selectLinkedTable = (tableName: string) => emit('selectTable', tableName);
const openTableInFocus = () => state.openFocusOnly(`table:${props.summary.name}`);
const openCallerInFocus = (caller: SchemaTableCaller) => state.openFocusOnly(`class:${caller.classKey}`);
const selectAccessSymbol = (symbolId: string) => state.select({ kind: 'symbol', id: symbolId });
</script>

<template>
  <article class="inspector details">
    <div class="meta-bar">
      <span class="meta-chip">{{ sourceLabels[summary.table.source] }}</span>
      <span class="meta-chip">{{ t('details.schemaPane.columnCount', { count: summary.columnCount }) }}</span>
      <span v-if="summary.relationCount > 0" class="meta-chip accent">{{ t('details.schemaPane.relationBadge', { count: summary.relationCount }) }}</span>
      <a v-if="sourceUrl" class="meta-link" :href="sourceUrl" target="_blank" rel="noreferrer">{{ t('details.sourceLink.other') }} <UiIcon name="external" :size="11" /></a>
      <button v-if="state.mode.value === 'architecture'" type="button" class="focus-action" @click="openTableInFocus">
        {{ t('details.schemaPane.openInFocus') }}
      </button>
    </div>

    <DetailSection id="schema.columns" :title="t('details.table.columns')" :count="summary.table.columns.length">
      <table class="grid-table">
        <tr v-for="column in summary.table.columns" :key="column.name">
          <td class="code name">
            <span>{{ column.name }}</span>
            <span v-if="column.primary_key" class="tag key">PK</span>
            <button v-if="fkByColumn.has(column.name)" type="button" class="fk-pill" @click="selectLinkedTable(fkByColumn.get(column.name)!)">
              FK → {{ fkByColumn.get(column.name) }}
            </button>
          </td>
          <td class="code muted-code">{{ formatColumnType(column) }}</td>
          <td class="use" :class="{ write: summary.writtenColumns.has(column.name) }">{{ describeColumnUse(column.name) }}</td>
        </tr>
      </table>
    </DetailSection>

    <DetailSection v-if="summary.outgoingFks.length > 0" id="schema.outgoing-fks" :title="t('details.schemaPane.outgoingFks')" :count="summary.outgoingFks.length">
      <ul class="entries">
        <li v-for="key in summary.outgoingFks" :key="`${key.table}:${key.columns.join(',')}`" class="entry-head">
          <span class="code">{{ key.columns.join(', ') }}</span>
          <UiIcon class="arrow" name="arrow-right" :size="12" />
          <button type="button" class="link" @click="selectLinkedTable(key.table)">{{ key.table }}</button>
          <span class="code faint">{{ key.references.join(', ') }}</span>
        </li>
      </ul>
    </DetailSection>

    <DetailSection v-if="summary.incomingFks.length > 0" id="schema.incoming-fks" :title="t('details.schemaPane.incomingFks')" :count="summary.incomingFks.length">
      <ul class="entries">
        <li v-for="key in summary.incomingFks" :key="`${key.table}:${key.columns.join(',')}`" class="entry-head">
          <button type="button" class="link" @click="selectLinkedTable(key.table)">{{ key.table }}</button>
          <span class="code faint">{{ key.columns.join(', ') }}</span>
          <UiIcon class="arrow" name="arrow-right" :size="12" />
          <span class="code">{{ key.references.join(', ') }}</span>
        </li>
      </ul>
    </DetailSection>

    <DetailSection id="schema.callers" :title="t('details.schemaPane.callers')" :count="summary.callers.length">
      <p v-if="summary.callers.length === 0" class="muted-note">{{ t('details.schemaPane.noCallers') }}</p>
      <ul v-else class="entries">
        <li v-for="caller in summary.callers" :key="caller.classKey" class="entry-head">
          <button type="button" class="link code" @click="openCallerInFocus(caller)">{{ caller.name }}</button>
          <span v-if="caller.writes" class="tag write">{{ t('details.shared.write') }}</span>
          <span v-if="caller.reads" class="tag">{{ t('details.shared.read') }}</span>
        </li>
      </ul>
    </DetailSection>

    <DetailSection v-if="summary.table.indexes.length > 0" id="schema.indexes" title="Index" :count="summary.table.indexes.length" closed>
      <table class="grid-table">
        <tr v-for="index in summary.table.indexes" :key="index.name">
          <td class="code name">{{ index.name }}</td>
          <td class="code muted-code">{{ index.columns.join(', ') }}</td>
          <td class="use">{{ describeIndexUse(index.unique) }}</td>
        </tr>
      </table>
    </DetailSection>

    <DetailSection v-if="accesses.length > 0" id="schema.accesses" :title="accessesTitle" :count="accesses.length" closed>
      <ul class="entries">
        <li v-for="(access, index) in accesses" :key="index" class="entry">
          <p class="entry-head">
            <button type="button" class="link" @click="selectAccessSymbol(access.from)">{{ describeSymbolName(state.report, access.from) }}</button>
            <span class="tag" :class="{ write: isWriteOperation(access.operation) }">{{ access.operation }}</span>
          </p>
          <DetailCode :text="access.sql" language="sql" />
        </li>
      </ul>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.inspector {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-3) var(--space-4) var(--space-5);
  scrollbar-color: var(--border-strong) transparent;
  scrollbar-width: thin;
}

.meta-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--border);
}

.meta-chip {
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card);
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.meta-chip.accent {
  border-color: var(--database-line);
  background: var(--database-bg);
  color: var(--database-ink);
}

.meta-link {
  color: var(--accent);
  font-size: 12px;
  text-decoration: none;
}

.meta-link:hover {
  text-decoration: underline;
}

.focus-action {
  margin-left: auto;
  padding: 3px 10px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  color: var(--accent);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.focus-action:hover {
  background: var(--accent);
  color: var(--on-accent);
}

.fk-pill {
  margin-left: 6px;
  padding: 0 6px;
  border: 1px solid var(--database-line);
  border-radius: var(--radius-sm);
  background: var(--database-bg);
  color: var(--database-ink);
  font-family: var(--font-code);
  font-size: 11px;
  line-height: 17px;
  cursor: pointer;
}

.fk-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.muted-note {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-sm);
}
</style>
