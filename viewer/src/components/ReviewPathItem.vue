<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePathToggles } from '../composables/usePathToggles';
import { isRouteText } from '../layout/code-text';
import { SCREEN_PATH_HINT } from '../view-data/review-units';
import type { PathEntry } from '../filter/path-groups';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ entry: PathEntry }>();
const { t } = useI18n();
const toggles = usePathToggles();
const enabled = computed(() => toggles.isEnabled(props.entry.path.key));
const changeCount = computed(() => props.entry.path.changeKeys?.length ?? 0);
</script>

<template>
  <li class="path-item" :class="{ on: enabled }">
    <label :title="entry.path.routeKind === 'screen' ? SCREEN_PATH_HINT : entry.path.names.join(' → ')">
      <input type="checkbox" :checked="enabled" @change="toggles.togglePathChoice(entry.path.key)">
      <span class="path-text">
        <BreakableText class="path-name" :class="{ code: isRouteText(entry.label) || entry.label.includes('.') }" :text="entry.label" />
        <span class="path-meta">{{ t('shell.reviewPathItem.changeCount', { count: changeCount }, changeCount) }}</span>
      </span>
    </label>
  </li>
</template>

<style scoped>
.path-item label {
  display: grid;
  grid-template-columns: 18px 1fr;
  gap: var(--space-2);
  align-items: start;
  padding: 8px var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.path-item label:hover {
  background: var(--card-hover);
}

input {
  margin: 3px 0 0;
  accent-color: var(--accent);
}

.path-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.path-name {
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.path-item.on .path-name {
  color: var(--ink-strong);
}

.path-meta {
  color: var(--muted);
  font-size: 12px;
}
</style>
