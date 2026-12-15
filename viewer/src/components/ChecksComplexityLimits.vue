<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ComplexityLimitRow } from '../filter/complexity-sheet';

defineProps<{ row: ComplexityLimitRow; showSeverity: boolean }>();
const { t } = useI18n();
</script>

<template>
  <tbody class="metric-group">
    <tr class="metric-row">
      <th scope="row" class="metric-cell">
        <span class="metric-name">{{ row.metric }}</span>
        <code class="metric-rule">{{ row.rule }}</code>
      </th>
      <td v-if="row.limit" class="value-cell">
        <span class="limit-value">{{ row.limit.value }}</span>
        <span v-if="row.limit.isDefault" class="limit-note">{{ t('guards.complexity.sheet.toolDefault') }}</span>
        <span v-if="showSeverity" :class="['limit-severity', row.limit.severity.tone]">{{ row.limit.severity.label }}</span>
      </td>
      <td v-else class="value-cell">
        <span class="limit-note">{{ t('guards.complexity.sheet.noGlobalLimit') }}</span>
      </td>
    </tr>
    <tr v-for="scoped in row.scoped" :key="scoped.files.join('|')" class="scoped-row">
      <th scope="row" class="scope-cell">
        <span class="scope-label">{{ t('guards.complexity.sheet.scopedTo') }}</span>
        <code v-for="file in scoped.files" :key="file" class="scope-file">{{ file }}</code>
      </th>
      <td class="value-cell">
        <span class="limit-value">{{ scoped.value }}</span>
        <span v-if="scoped.isDefault" class="limit-note">{{ t('guards.complexity.sheet.toolDefault') }}</span>
        <span v-if="showSeverity" :class="['limit-severity', scoped.severity.tone]">{{ scoped.severity.label }}</span>
      </td>
    </tr>
  </tbody>
</template>

<style scoped src="./checks-complexity.css"></style>
