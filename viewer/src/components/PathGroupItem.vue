<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { isRouteText } from '../lib/code-text';
import type { PathGroup } from '../lib/path-groups';
import PathCluster from './PathCluster.vue';
import PathEntryRow from './PathEntryRow.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ group: PathGroup }>();
const toggles = usePathToggles();
const open = ref(true);
const paths = computed(() => props.group.entries.map((entry) => entry.path));
const enabledCount = computed(() => paths.value.filter((path) => toggles.isEnabled(path.key)).length);
</script>

<template>
  <li class="group">
    <div class="group-head">
      <button class="fold" :aria-expanded="open" @click="open = !open"><UiIcon :name="open ? 'chevron-down' : 'chevron-right'" :size="12" /></button>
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
      <template v-for="cluster in group.clusters" :key="cluster.key">
        <PathCluster v-if="cluster.entries.length > 1" :cluster="cluster" />
        <PathEntryRow v-else-if="cluster.entries[0]" :entry="cluster.entries[0]" />
      </template>
    </ol>
  </li>
</template>

<style scoped src="./path-group.css"></style>
