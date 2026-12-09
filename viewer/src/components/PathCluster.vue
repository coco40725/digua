<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePathToggles } from '../composables/usePathToggles';
import { CHANGE_LABELS } from '../lib/labels';
import type { PathCluster } from '../lib/path-groups';
import KindIcon from './KindIcon.vue';
import PathEntryRow from './PathEntryRow.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ cluster: PathCluster }>();
const toggles = usePathToggles();
const open = ref(false);
const paths = computed(() => props.cluster.entries.map((entry) => entry.path));
const enabledCount = computed(() => paths.value.filter((path) => toggles.isEnabled(path.key)).length);
const TONE_LABELS = { added: CHANGE_LABELS.added, modified: CHANGE_LABELS.body, removed: CHANGE_LABELS.removed };
const TONE_MARKS = { added: 'A', modified: 'M', removed: 'D' };
</script>

<template>
  <li class="cluster">
    <div class="cluster-head">
      <button class="fold" :aria-expanded="open" :aria-label="open ? '收起' : '展開'" @click="open = !open"><UiIcon :name="open ? 'chevron-down' : 'chevron-right'" :size="12" /></button>
      <label :title="cluster.path">
        <input
          type="checkbox"
          :checked="enabledCount === paths.length"
          :indeterminate="enabledCount > 0 && enabledCount < paths.length"
          @change="toggles.applyPathChoice(paths, enabledCount < paths.length)"
        >
        <KindIcon name="file" :size="13" class="file-icon" />
        <span class="cluster-text">
          <span class="cluster-label">{{ cluster.label }}</span>
          <span class="cluster-meta">
            <span class="count">{{ cluster.entries.length }} 條</span>
            <span v-for="counted in cluster.tones" :key="counted.tone" class="badge" :class="counted.tone" :title="`${counted.count} 個${TONE_LABELS[counted.tone]}的方法`">{{ TONE_MARKS[counted.tone] }} {{ counted.count }}</span>
          </span>
        </span>
      </label>
    </div>
    <ol v-if="open">
      <PathEntryRow v-for="entry in cluster.entries" :key="entry.path.key" :entry="entry" />
    </ol>
  </li>
</template>

<style scoped src="./path-group.css"></style>
