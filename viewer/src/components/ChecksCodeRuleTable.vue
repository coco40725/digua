<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CodeRuleRow } from '../filter/code-rule-table';

const props = defineProps<{ tableRows: readonly CodeRuleRow[] }>();
const { t } = useI18n();
const regions = computed(() => props.tableRows[0]?.cells.map((cell) => cell.region) ?? []);
</script>

<template>
  <table class="check-table">
    <thead>
      <tr>
        <th scope="col">{{ t('guards.codeRules.rule') }}</th>
        <th v-for="region in regions" :key="region" scope="col">{{ t(`guards.region.${region}`) }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in tableRows" :key="row.topic">
        <th scope="row">{{ row.label }}</th>
        <td v-for="cell in row.cells" :key="cell.region">
          <span v-if="cell.lines.length === 0" :class="{ gap: cell.isGap, absent: !cell.isGap }">{{ t('guards.codeRules.notFound') }}</span>
          <span v-for="(line, index) in cell.lines" :key="index" class="limit-line">
            <span>{{ line.limit }}</span>
            <code v-for="file in line.files" :key="file">{{ file }}</code>
            <span v-for="note in line.notes" :key="note" class="limit-note">{{ note }}</span>
          </span>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped src="./checks-pane.css"></style>
<style scoped>
.gap {
  color: var(--change);
}

.absent,
.limit-note {
  color: var(--muted);
}

.limit-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2);
}

.limit-line code {
  color: var(--text);
  font-family: var(--font-code);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.limit-note {
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}
</style>
