<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardSource } from '../view-data/architecture';
import ChecksFoldout from './ChecksFoldout.vue';
import ChecksRuleRows from './ChecksRuleRows.vue';

const props = defineProps<{ sources: readonly GuardSource[] }>();
const { t } = useI18n();
const files = computed(() => props.sources.map((source) => {
  const nameStart = source.path.lastIndexOf('/') + 1;

  return { path: source.path, name: source.path.slice(nameStart), folder: source.path.slice(0, nameStart), ruleRows: (source.rules ?? []).map((rule) => ({ names: [rule], note: '' })) };
}));
</script>

<template>
  <template v-for="file in files" :key="file.path">
    <ChecksFoldout v-if="file.ruleRows.length > 0" :title="file.name" :meta="t('guards.list.ruleCount', { count: file.ruleRows.length }, file.ruleRows.length)" :subtitle="file.folder" code>
      <ChecksRuleRows :rule-rows="file.ruleRows" />
    </ChecksFoldout>
    <div v-else class="unread-file">
      <span class="code file-name">{{ file.name }}</span>
      <span class="unread-note">{{ t('guards.list.noRules') }}</span>
      <span class="code file-folder">{{ file.folder }}</span>
    </div>
  </template>
</template>

<style scoped>
.unread-file {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px var(--space-2);
  padding: 11px 0 11px 22px;
  border-bottom: 1px solid var(--border);
}

.file-name {
  color: var(--ink-strong);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.unread-note {
  color: var(--muted);
  font-size: var(--text-sm);
}

.file-folder {
  flex-basis: 100%;
  color: var(--muted);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}
</style>
