<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { GuardSource } from '../view-data/architecture';

defineProps<{ source: GuardSource }>();
const { t } = useI18n();
</script>

<template>
  <li class="source-card">
    <div class="source-head">
      <span class="source-tool">{{ source.tool }}</span>
      <span class="source-path code">{{ source.path }}</span>
    </div>
    <ul v-if="source.rules && source.rules.length > 0" class="source-rules">
      <li v-for="rule in source.rules" :key="rule" class="source-rule code">{{ rule }}</li>
    </ul>
    <p v-else class="source-empty">{{ t('guards.detail.rulesEmpty') }}</p>
  </li>
</template>

<style scoped src="./checks-pane.css"></style>
