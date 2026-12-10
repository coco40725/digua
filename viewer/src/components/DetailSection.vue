<script setup lang="ts">
import { computed } from 'vue';
import { useDetailSections } from '../composables/useDetailSections';

const props = defineProps<{ id: string; title: string; count?: number | string; closed?: boolean }>();
const sections = useDetailSections();
const collapsed = computed(() => sections.isCollapsed(props.id, props.closed));

function toggleSection(): void {
  sections.toggleSection(props.id, props.closed);
}
</script>

<template>
  <section class="detail-section">
    <h3>
      <slot name="aside" />
      <button type="button" :aria-expanded="!collapsed" @click="toggleSection">
        <span class="chevron" :class="{ collapsed }" aria-hidden="true" />
        <span>{{ title }}</span>
        <span v-if="count !== undefined" class="count">{{ count }}</span>
      </button>
    </h3>
    <div v-show="!collapsed" class="body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.detail-section {
  border-top: 1px solid var(--border);
}

h3 {
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
}

button {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: 1;
  padding: var(--space-3) 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: var(--text-sm);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

button:hover {
  color: var(--ink);
}

.chevron {
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
}

.chevron.collapsed {
  transform: rotate(-45deg);
}

.count {
  padding: 0 6px;
  border-radius: 9px;
  background: var(--subtle);
  color: var(--muted);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.body {
  padding-bottom: var(--space-4);
}
</style>
