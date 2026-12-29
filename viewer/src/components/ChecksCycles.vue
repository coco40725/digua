<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardFinding } from '../filter/architecture-guards';
import { sortByBreaks } from '../filter/finding-groups';
import ChecksCycleRow from './ChecksCycleRow.vue';

const props = defineProps<{ findings: readonly GuardFinding[] }>();
const { t } = useI18n();
const sorted = computed(() => sortByBreaks(props.findings));
</script>

<template>
  <p class="note">{{ t('guards.cycles.note') }}<template v-if="findings.length > 1"> {{ t('guards.cycles.order') }}</template></p>
  <table v-if="findings.length > 0" class="check-table actionable">
    <thead>
      <tr>
        <th scope="col">{{ t('guards.cycles.members') }}</th>
        <th scope="col" class="narrow">{{ t('guards.cycles.breaks') }}</th>
        <td class="narrow" />
      </tr>
    </thead>
    <ChecksCycleRow v-for="finding in sorted" :key="finding.id" :finding="finding" />
  </table>
</template>

<style scoped src="./checks-pane.css"></style>
