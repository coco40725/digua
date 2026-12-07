<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { useReviewContext } from '../composables/useReviewState';
import { isRouteText } from '../lib/code-text';
import type { PathGroup } from '../lib/path-groups';

const props = defineProps<{ group: PathGroup }>();
const state = useReviewContext();
const toggles = usePathToggles();
const open = ref(true);
const paths = computed(() => props.group.entries.map((entry) => entry.path));
const isReview = computed(() => state.mode.value === 'review');
const enabledCount = computed(() => paths.value.filter((path) => toggles.isEnabled(path.key)).length);
</script>

<template>
  <li class="group">
    <div class="group-head">
      <button class="fold" :aria-expanded="open" @click="open = !open">{{ open ? '▾' : '▸' }}</button>
      <label>
        <input
          type="checkbox"
          :checked="enabledCount === paths.length"
          :indeterminate="enabledCount > 0 && enabledCount < paths.length"
          @change="toggles.applyPathChoice(paths, enabledCount < paths.length)"
        >
        <span class="group-label" :class="{ code: isRouteText(group.label) }">{{ group.label }}</span>
      </label>
      <span class="count">{{ group.entries.length }}</span>
    </div>
    <ol v-if="open">
      <li
        v-for="entry in group.entries"
        :key="entry.path.key"
        class="path"
        :class="{ focused: state.focusedPathKey.value === entry.path.key, off: isReview && !toggles.isEnabled(entry.path.key) }"
        @mouseenter="state.focusPath(toggles.isEnabled(entry.path.key) ? entry.path.key : undefined)"
      >
        <label :title="entry.path.names.join(' → ')">
          <input type="checkbox" :checked="toggles.isEnabled(entry.path.key)" @change="toggles.togglePathChoice(entry.path.key)">
          <span class="number">{{ entry.number }}</span>
          <span class="label">{{ entry.label }}</span>
        </label>
      </li>
    </ol>
  </li>
</template>

<style scoped src="./path-group.css"></style>
