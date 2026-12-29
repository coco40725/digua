<script setup lang="ts">
import { computed } from 'vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

defineProps<{ title: string; meta?: string; subtitle?: string; code?: boolean }>();
const open = defineModel<boolean>('open', { default: false });
const chevron = computed((): UiIconName => (open.value ? 'chevron-down' : 'chevron-right'));

function toggleOpen(): void {
  open.value = !open.value;
}
</script>

<template>
  <section class="foldout">
    <button type="button" class="foldout-toggle" :aria-expanded="open" @click="toggleOpen">
      <UiIcon :name="chevron" :size="14" class="foldout-chevron" />
      <span class="foldout-title" :class="{ code }">{{ title }}</span>
      <span v-if="meta" class="foldout-meta">{{ meta }}</span>
      <span v-if="subtitle" class="foldout-subtitle code">{{ subtitle }}</span>
    </button>
    <div v-if="open" class="foldout-body"><slot /></div>
  </section>
</template>

<style scoped>
.foldout {
  border-bottom: 1px solid var(--border);
}

.foldout-toggle {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px var(--space-2);
  width: 100%;
  padding: 11px 0;
  border: 0;
  background: transparent;
  color: var(--ink-strong);
  font: inherit;
  font-size: var(--text-md);
  text-align: left;
  cursor: pointer;
}

.foldout-toggle:hover .foldout-title {
  color: var(--accent);
}

.foldout-toggle:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-radius: var(--radius-sm);
}

.foldout-chevron {
  flex: none;
  align-self: center;
}

.foldout-title {
  min-width: 0;
  overflow-wrap: anywhere;
}

.foldout-title.code {
  font-size: var(--text-sm);
}

.foldout-meta {
  color: var(--muted);
  font-size: var(--text-sm);
}

.foldout-subtitle {
  flex-basis: 100%;
  padding-left: 22px;
  color: var(--muted);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.foldout-body {
  padding: 0 0 var(--space-2) 22px;
}
</style>
