<script setup lang="ts">
import { describeSourceLink } from '../view-data/source-links';
import UiIcon from './UiIcon.vue';
import type { DetailTag } from '../view-data/symbol-details';

withDefaults(defineProps<{ trail?: string[]; title: string; tags?: DetailTag[]; summary?: string; sourceUrl?: string }>(), {
  trail: () => [],
  tags: () => [],
  summary: undefined,
  sourceUrl: undefined,
});
</script>

<template>
  <header class="detail-header">
    <p v-if="trail.length > 0" class="trail">
      <template v-for="(part, index) in trail" :key="index">
        <UiIcon v-if="index > 0" name="chevron-right" :size="12" class="separator" />
        <span>{{ part }}</span>
      </template>
    </p>
    <h2>{{ title }}</h2>
    <p v-if="tags.length > 0" class="tags">
      <span v-for="tag in tags" :key="tag.label" class="tag" :class="tag.tone" :title="tag.hint">{{ tag.label }}</span>
    </p>
    <p v-if="summary" class="summary">{{ summary }}</p>
    <div v-if="sourceUrl || $slots.actions" class="actions">
      <a v-if="sourceUrl" class="action" :href="sourceUrl" target="_blank" rel="noopener">{{ describeSourceLink(sourceUrl) }}<UiIcon name="external" :size="12" /></a>
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.detail-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-4);
}

.trail {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
  color: var(--muted);
  font-size: var(--text-sm);
}

.trail {
  align-items: center;
}

.separator {
  color: var(--disabled);
}

h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-lg);
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
}

.tag {
  padding: 1px 7px;
  border-radius: var(--radius-sm);
  background: var(--subtle);
  color: var(--text);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 1.5;
}

.tag.change {
  background: color-mix(in srgb, var(--change) 18%, transparent);
  color: var(--change);
}

.tag.added {
  background: color-mix(in srgb, var(--added) 18%, transparent);
  color: var(--added);
}

.tag.write {
  background: color-mix(in srgb, var(--write) 18%, transparent);
  color: var(--write);
}

.tag.guess {
  border: 1px dashed var(--external-line);
  background: transparent;
  color: var(--external-ink);
}

.summary {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-base);
  line-height: 1.65;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.action,
.actions :slotted(button) {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  height: 28px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-sm);
  text-decoration: none;
  cursor: pointer;
}

.action:hover,
.actions :slotted(button:hover) {
  border-color: var(--accent);
  color: var(--ink);
}
</style>
