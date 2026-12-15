<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardSourceGroup } from '../filter/guard-groups';
import ChecksComplexityCard from './ChecksComplexityCard.vue';
import ChecksSourceCard from './ChecksSourceCard.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

defineProps<{ group: GuardSourceGroup }>();
const { t } = useI18n();
const open = ref(false);
const chevron = computed((): UiIconName => (open.value ? 'chevron-down' : 'chevron-right'));

function toggleOpen(): void {
  open.value = !open.value;
}
</script>

<template>
  <li v-if="group.missingHint" class="topic-card missing">
    <div class="topic-heading">
      <span class="topic-title">{{ group.title }}{{ t('guards.complexity.missing.separator') }}<span class="missing-label">{{ group.subtitle }}</span></span>
    </div>
    <p class="missing-hint">{{ group.missingHint }}</p>
  </li>
  <li v-else class="topic-card">
    <button type="button" class="topic-toggle" :aria-expanded="open" @click="toggleOpen">
      <UiIcon :name="chevron" :size="13" />
      <span class="topic-title">{{ group.title }}</span>
      <span class="topic-meta">{{ group.subtitle }}</span>
    </button>
    <div v-if="group.governedUnits.length > 0" class="governed-row">
      <span class="governed-label">{{ t('guards.topics.governedLabel') }}</span>
      <span v-for="unit in group.governedUnits" :key="unit" class="governed-chip code">{{ unit }}</span>
    </div>
    <ul v-if="open" class="topic-sources">
      <template v-if="group.complexitySheets">
        <ChecksComplexityCard v-for="sheet in group.complexitySheets" :key="`${sheet.tool}:${sheet.path}`" :sheet="sheet" />
      </template>
      <template v-else>
        <ChecksSourceCard v-for="source in group.sources" :key="`${source.kind}:${source.path}`" :source="source" />
      </template>
    </ul>
  </li>
</template>

<style scoped src="./checks-pane.css"></style>
