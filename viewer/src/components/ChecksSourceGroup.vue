<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardSourceGroup } from '../filter/guard-groups';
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
  <li class="topic-card">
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
      <ChecksSourceCard v-for="source in group.sources" :key="`${source.kind}:${source.path}`" :source="source" />
    </ul>
  </li>
</template>

<style scoped src="./checks-pane.css"></style>
