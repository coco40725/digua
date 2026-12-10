<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import { useDependencyText } from '../composables/useDependencyText';
import { useReviewContext } from '../composables/useReviewState';
import type { MatrixCell, MatrixHeader } from '../layout/dependency-matrix';
import IconButton from './IconButton.vue';

const props = defineProps<{ cell: MatrixCell; from?: MatrixHeader; to?: MatrixHeader }>();
const emit = defineEmits<{ open: [header: MatrixHeader]; close: [] }>();
const { t } = useI18n();
const state = useReviewContext();
const text = useDependencyText(state.report, computed(() => state.dependencyLevel.value));
const ends = computed(() => [props.from, props.to].filter((header): header is MatrixHeader => header !== undefined));
const notes = computed(() => {
  const edge = props.cell.edge;
  const flags = [
    { text: t('canvas.dependency.edgeViolation'), problem: true, shown: edge.violation === true },
    { text: t('canvas.dependency.grid.cycle'), problem: true, shown: edge.in_cycle === true },
    { text: t('canvas.dependency.grid.outside'), problem: false, shown: props.from?.card === undefined || props.to?.card === undefined },
  ];

  return flags.filter((flag) => flag.shown);
});

const describeName = (header: MatrixHeader | undefined) => header?.name.full ?? '';
const title = computed(() => t('canvas.dependency.grid.detailEnds', { from: describeName(props.from), to: describeName(props.to) }));
const isOpenable = (header: MatrixHeader) => header.card !== undefined || header.item?.unit !== undefined || header.item?.external?.kind === 'database';

function emitOpen(header: MatrixHeader): void {
  emit('open', header);
}

function emitClose(): void {
  emit('close');
}
</script>

<template>
  <section class="matrix-detail" :aria-label="t('canvas.dependency.grid.detailTitle')" @keydown.esc="emitClose">
    <header>
      <h3>{{ title }}</h3>
      <IconButton icon="close" :label="t('canvas.dependency.grid.close')" @click="emitClose" />
    </header>
    <p class="count">{{ t('canvas.dependency.grid.counts', { count: cell.edge.count }, cell.edge.count) }}</p>
    <p class="kinds">{{ text.listKinds(cell.edge).join(' · ') }}</p>
    <ul v-if="notes.length > 0" class="notes">
      <li v-for="note in notes" :key="note.text" :class="{ problem: note.problem }">{{ note.text }}</li>
    </ul>
    <pre v-if="text.listCutLines(cell.edge).length > 0" class="sites">{{ text.listCutLines(cell.edge).join('\n') }}</pre>
    <div class="actions">
      <template v-for="header in ends" :key="header.id">
        <button v-if="isOpenable(header)" type="button" @click="emitOpen(header)">{{ t('canvas.dependency.grid.openRow', { name: describeName(header) }) }}</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.matrix-detail {
  position: absolute;
  right: var(--space-4);
  bottom: var(--space-4);
  z-index: 6;
  box-sizing: border-box;
  width: min(420px, calc(100% - 2 * var(--space-4)));
  max-height: calc(100% - 2 * var(--space-4));
  padding: var(--space-3) var(--space-4);
  overflow: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
  color: var(--text);
}

header {
  display: flex;
  align-outsideItems: flex-start;
  gap: var(--space-2);
}

h3 {
  flex: 1;
  min-width: 0;
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-base);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.count {
  margin: var(--space-1) 0 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}

.kinds {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.notes {
  margin: var(--space-2) 0 0;
  padding-left: var(--space-4);
  color: var(--muted);
  font-size: var(--text-xs);
}

.notes .problem {
  color: var(--problem);
}

.sites {
  margin: var(--space-2) 0 0;
  padding: var(--space-2);
  overflow-x: auto;
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-code);
  font-size: 12px;
  white-space: pre;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.actions button {
  height: 28px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease;
}

.actions button:hover {
  border-color: var(--accent);
  color: var(--ink);
}

@media (prefers-reduced-motion: reduce) {
  .actions button {
    transition: none;
  }
}
</style>
