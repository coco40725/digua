<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSetupChecks } from '../composables/useSetupChecks';
import { listFailedChecks, type SetupCheck } from '../start/setup-checks';

const { t, locale } = useI18n();
const checks = useSetupChecks(() => locale.value);
const failedChecks = computed(() => listFailedChecks(checks.value));
const hasRequiredMissing = computed(() => failedChecks.value.some((check) => check.required));

function describeLevel(check: SetupCheck): string {
  return check.required ? t('start.setupPanel.required') : t('start.setupPanel.optional');
}

function describeFound(check: SetupCheck): string {
  return check.found ?? t('start.setupPanel.notFound');
}
</script>

<template>
  <section v-if="failedChecks.length > 0" class="setup-panel" :class="{ blocking: hasRequiredMissing }" aria-labelledby="setup-heading">
    <h2 id="setup-heading">{{ t('start.setupPanel.title') }}</h2>
    <p class="setup-intro">{{ t('start.setupPanel.intro') }}</p>
    <ul>
      <li v-for="check in failedChecks" :key="check.id" :class="{ required: check.required }">
        <span class="setup-level">{{ describeLevel(check) }}</span>
        <span class="setup-name">{{ check.name }}</span>
        <span class="setup-found">{{ describeFound(check) }}</span>
        <p v-if="check.hint" class="setup-hint">{{ check.hint }}</p>
      </li>
    </ul>
  </section>
</template>
