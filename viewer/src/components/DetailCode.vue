<script setup lang="ts">
import { computed } from 'vue';
import { useDetailSections } from '../composables/useDetailSections';
import { splitDiffLines } from '../lib/symbol-details';

const props = defineProps<{ text: string; diff?: boolean }>();
const lines = computed(() => (props.diff ? splitDiffLines(props.text) : []));
const sections = useDetailSections();
</script>

<template>
  <div v-if="diff" class="code-block diff code" :class="{ nowrap: !sections.wrapCode.value }">
    <div v-for="(line, index) in lines" :key="index" class="line" :class="line.kind">
      <template v-if="line.kind !== 'hunk'">
        <span class="number" aria-hidden="true">{{ line.number }}</span>
        <span class="marker">{{ line.marker }}</span>
      </template>
      <span class="text" :style="{ '--hang': `${line.indent + 2}ch` }">{{ line.text }}</span>
    </div>
  </div>
  <pre v-else class="code-block code">{{ text }}</pre>
</template>

<style scoped>
.code-block {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--code-bg);
  color: var(--text);
  font-size: var(--code-size);
  line-height: 1.6;
  white-space: pre-wrap;
  tab-size: 4;
  overflow-wrap: anywhere;
}

.diff {
  padding: var(--space-1) 0;
}

.nowrap {
  overflow-x: auto;
}

.nowrap .line {
  width: max-content;
  min-width: 100%;
}

.nowrap .text {
  white-space: pre;
}

.line {
  display: grid;
  grid-template-columns: 4ch 2ch minmax(0, 1fr);
  padding-right: var(--space-3);
}

.number {
  padding-right: 1ch;
  color: var(--diff-number);
  text-align: right;
  user-select: none;
}

.marker {
  text-align: center;
  user-select: none;
}

.text {
  min-width: 0;
  padding-left: var(--hang);
  text-indent: calc(-1 * var(--hang));
  white-space: pre-wrap;
  overflow-wrap: break-word;
}

.added {
  background: var(--diff-added-bg);
}

.added .marker {
  color: var(--added);
}

.removed {
  background: var(--diff-removed-bg);
}

.removed .marker {
  color: var(--write);
}

.hunk {
  margin: var(--space-1) 0;
  color: var(--muted);
}

.hunk:first-child {
  margin-top: 0;
}

.hunk .text {
  grid-column: 1 / -1;
  padding-left: calc(var(--space-3) + var(--hang));
}
</style>
