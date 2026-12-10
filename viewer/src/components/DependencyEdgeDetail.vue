<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import IconButton from './IconButton.vue';

defineProps<{ text: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

function emitClose(): void {
  emit('close');
}
</script>

<template>
  <section class="edge-detail" :aria-label="t('canvas.dependency.grid.detailTitle')" @keydown.esc="emitClose">
    <header>
      <h3>{{ t('canvas.dependency.grid.detailTitle') }}</h3>
      <IconButton icon="close" :label="t('canvas.dependency.grid.close')" @click="emitClose" />
    </header>
    <p class="text">{{ text }}</p>
  </section>
</template>

<style scoped>
.edge-detail {
  position: absolute;
  right: var(--space-4);
  bottom: var(--space-4);
  z-index: 6;
  box-sizing: border-box;
  width: min(420px, calc(100% - 2 * var(--space-4)));
  max-height: calc(100% - 2 * var(--space-4));
  padding: var(--space-3) var(--space-4);
  overflow: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
  color: var(--text);
}

header {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

h3 {
  flex: 1;
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-base);
  font-weight: 600;
}

.text {
  margin: var(--space-1) 0 0;
  color: var(--ink);
  font-size: var(--text-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
