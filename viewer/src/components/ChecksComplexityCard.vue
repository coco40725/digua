<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ComplexitySheet } from '../filter/complexity-sheet';
import ChecksComplexityLimits from './ChecksComplexityLimits.vue';

const props = defineProps<{ sheet: ComplexitySheet }>();
const { t } = useI18n();
const sharedSeverity = computed(() => {
  const severity = props.sheet.severity;

  if (severity === undefined) return undefined;

  return { tone: severity.tone, label: t(severity.tone === 'block' ? 'guards.complexity.sheet.allBlock' : 'guards.complexity.sheet.allWarn') };
});
const showRowSeverity = computed(() => sharedSeverity.value === undefined);
</script>

<template>
  <li class="complexity-card">
    <div class="card-head">
      <span class="source-tool">{{ sheet.tool }}</span>
      <code class="card-path">{{ sheet.path }}</code>
      <span v-if="sharedSeverity" :class="['shared-severity', sharedSeverity.tone]">{{ sharedSeverity.label }}</span>
    </div>
    <table v-if="sheet.limitRows.length > 0" class="limits">
      <thead>
        <tr>
          <th scope="col">{{ t('guards.complexity.sheet.metric') }}</th>
          <th scope="col" class="value-head">{{ t('guards.complexity.sheet.limit') }}</th>
        </tr>
      </thead>
      <ChecksComplexityLimits v-for="row in sheet.limitRows" :key="`${row.metric}:${row.rule}`" :row="row" :show-severity="showRowSeverity" />
    </table>
    <div v-if="sheet.exemptions.length > 0" class="exemptions">
      <h4>{{ t('guards.complexity.sheet.exemptionsHeading') }}</h4>
      <div v-for="exemption in sheet.exemptions" :key="exemption.files.join('|')" class="exempt-row">
        <ul class="exempt-files" :aria-label="t('guards.complexity.sheet.exemptPaths')">
          <li v-for="file in exemption.files" :key="file"><code>{{ file }}</code></li>
        </ul>
        <p class="exempt-metrics"><span class="exempt-label">{{ t('guards.complexity.sheet.exemptMetrics') }}</span>{{ exemption.metrics }}</p>
      </div>
    </div>
  </li>
</template>

<style scoped src="./checks-pane.css"></style>
<style scoped src="./checks-complexity.css"></style>
