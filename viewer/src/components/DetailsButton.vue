<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const emit = defineEmits<{ press: [] }>();
const { t } = useI18n();

function emitPress(): void {
  emit('press');
}
</script>

<template>
  <button type="button" class="details-button nodrag nopan" :title="t('details.detailsButton.label')" :aria-label="t('details.detailsButton.label')" @click.stop="emitPress" @keydown.enter.stop @keydown.space.stop>
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.4" />
      <path d="M8 7.2v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
    </svg>
  </button>
</template>

<style scoped>
.details-button {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: auto;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  opacity: 0;
}

.details-button:hover {
  border-color: var(--border-strong);
  background: var(--surface);
  color: var(--ink);
}

.details-button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  opacity: 1;
}
</style>
