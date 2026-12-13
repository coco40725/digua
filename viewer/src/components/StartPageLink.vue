<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { isStartPath, START_PATH } from '../start/start-page';

const { t } = useI18n();

function openStartPage(event: MouseEvent): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }

  if (isStartPath(window.location.pathname)) {
    event.preventDefault();
    window.history.replaceState(null, '', START_PATH);
    window.location.reload();
  }
}
</script>

<template>
  <a class="start-link" :href="START_PATH" :title="t('start.pageLink.title')" @click="openStartPage">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
    {{ t('start.pageLink.label') }}
  </a>
</template>

<style scoped>
.start-link {
  display: flex;
  flex-shrink: 0;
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
