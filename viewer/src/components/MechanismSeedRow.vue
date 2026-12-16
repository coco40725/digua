<script setup lang="ts">
defineProps<{ label: string; summary?: string; checked: boolean }>();
const emit = defineEmits<{ toggle: [] }>();

function emitToggle(): void {
  emit('toggle');
}
</script>

<template>
  <li>
    <label>
      <input type="checkbox" :checked="checked" @change="emitToggle">
      <span class="text">
        <span class="channel">{{ label }}</span>
        <span v-if="summary" class="summary">{{ summary }}</span>
      </span>
    </label>
  </li>
</template>

<style scoped>
label {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  gap: var(--space-2);
  align-items: start;
  padding: 6px var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

label:hover {
  background: var(--card-hover);
}

input {
  margin: 3px 0 0;
  accent-color: var(--accent);
}

.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.channel {
  color: var(--ink);
  font-family: var(--font-code);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.summary {
  color: var(--muted);
  font-size: 12px;
}
</style>
