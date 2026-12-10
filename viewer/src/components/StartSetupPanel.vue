<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSetupChecks } from '../composables/useSetupChecks';
import { listMissingNames, type SetupCheck } from '../start/setup-checks';

const { t, locale } = useI18n();
const checks = useSetupChecks(() => locale.value);
const missingNames = computed(() => listMissingNames(checks.value));

function describeFound(check: SetupCheck): string {
  return check.found ?? t('start.setupPanel.notFound');
}
</script>

<template>
  <details v-if="checks.length > 0" class="setup-panel">
    <summary>
      <svg class="summary-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>
      <span class="setup-title">{{ t('start.setupPanel.title') }}</span>
      <span v-if="missingNames.length > 0" class="setup-summary">{{ t('start.setupPanel.missing', { names: missingNames.join(t('start.setupPanel.separator')) }) }}</span>
    </summary>
    <ul>
      <li v-for="check in checks" :key="check.id">
        <span class="setup-name">{{ check.name }}</span>
        <span class="setup-found" :class="{ absent: !check.available }">{{ describeFound(check) }}</span>
        <p class="setup-purpose">{{ check.purpose }}</p>
        <p v-if="check.hint" class="setup-hint">{{ check.hint }}</p>
      </li>
    </ul>
  </details>
</template>
