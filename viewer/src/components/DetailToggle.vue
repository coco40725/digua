<script setup lang="ts">
import { computed, ref, useId } from 'vue';

const props = defineProps<{ text: string; detail?: string; up?: boolean }>();
const open = ref(false);
const hasDetail = computed(() => props.detail !== undefined && props.detail !== '');
const popupId = useId();

function toggleDetail(): void {
  open.value = !open.value;
}

function hideDetail(): void {
  open.value = false;
}
</script>

<template>
  <span v-if="hasDetail" class="detail-toggle" @keydown.esc="hideDetail">
    <button type="button" class="trigger" :aria-expanded="open" :aria-controls="popupId" :title="detail" @click="toggleDetail">{{ text }}</button>
    <span v-if="open" :id="popupId" class="popup" :class="{ up }" role="status">{{ detail }}</span>
  </span>
  <span v-else>{{ text }}</span>
</template>

<style scoped>
.detail-toggle {
  position: relative;
  display: inline-flex;
  min-width: 0;
}

.trigger {
  min-width: 0;
  padding: 0;
  border: 0;
  border-bottom: 1px dashed currentColor;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.trigger:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.popup {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  box-sizing: border-box;
  width: max-content;
  max-width: min(420px, 80vw);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
  color: var(--text);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.popup.up {
  top: auto;
  bottom: calc(100% + 6px);
}
</style>
