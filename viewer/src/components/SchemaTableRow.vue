<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { SchemaTableSummary } from '../filter/schema-browser';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ entry: SchemaTableSummary; active: boolean; touched: boolean }>();
const emit = defineEmits<{ select: [tableName: string] }>();
const { t } = useI18n();

const formatMatchedColumns = (columns: readonly string[]) => t('details.schemaPane.matchedColumn', { columns: columns.slice(0, 3).join(', ') });

function emitSelect(): void {
  emit('select', props.entry.name);
}
</script>

<template>
  <button type="button" class="table-row" :class="{ active, touched }" @click="emitSelect">
    <span class="row-top">
      <BreakableText class="table-name" :text="entry.name" />
      <span v-if="entry.relationCount > 0" class="meta-badge">{{ entry.relationCount }}</span>
    </span>
    <span class="row-meta">
      <span>{{ t('details.schemaPane.columnCount', { count: entry.columnCount }) }}</span>
      <span v-if="entry.writerCount > 0" class="write-meta">{{ t('details.shared.write') }} {{ entry.writerCount }}</span>
      <span v-if="entry.readerCount > 0">{{ t('details.shared.read') }} {{ entry.readerCount }}</span>
    </span>
    <span v-if="entry.matchedColumns.length > 0" class="matched-col">{{ formatMatchedColumns(entry.matchedColumns) }}</span>
  </button>
</template>

<style scoped src="./schema-table-list.css"></style>
