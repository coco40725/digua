<script setup lang="ts">
import { computed } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import type { PathEntry } from '../lib/path-groups';

const props = defineProps<{ entry: PathEntry }>();
const state = useReviewContext();
const toggles = usePathToggles();
const enabled = computed(() => toggles.isEnabled(props.entry.path.key));
</script>

<template>
  <li
    class="path"
    :class="{ off: state.mode.value === 'review' && !enabled }"
  >
    <label :title="entry.path.names.join(' → ')">
      <input type="checkbox" :checked="enabled" @change="toggles.togglePathChoice(entry.path.key)">
      <span class="number">{{ entry.number }}</span>
      <span class="label">{{ entry.label }}</span>
    </label>
  </li>
</template>

<style scoped src="./path-group.css"></style>
