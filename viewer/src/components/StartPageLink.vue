<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { START_PATH } from '../start/start-page';

const { t } = useI18n();
</script>

<template>
  <Teleport defer to=".top-bar">
    <a class="start-link" :href="START_PATH" :title="t('start.pageLink.title')">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      {{ t('start.pageLink.label') }}
    </a>
  </Teleport>
</template>

<style scoped>
.start-link {
  display: flex;
  order: -1;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 10px 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-sm);
  text-decoration: none;
  white-space: nowrap;
}

.start-link:hover {
  border-color: var(--accent);
  color: var(--ink);
}

.start-link svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
