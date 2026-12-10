<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, ref } from 'vue';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import { MATRIX_CAPTION, MATRIX_CELL, MATRIX_INDEX_WIDTH, MATRIX_PADDING, type CycleMatrixCell } from '../layout/cycle-matrix';
import MatrixRowName from './MatrixRowName.vue';

const props = defineProps<{ node: PlacedDependencyNode; activeId?: string; pair?: CycleMatrixCell; titles: ReadonlyMap<string, string> }>();
const emit = defineEmits<{ pair: [cell: CycleMatrixCell]; leave: [] }>();
const { t } = useI18n();
const matrix = computed(() => props.node.matrix);
const cycleName = computed(() => t('canvas.dependency.matrix.name', { number: (props.node.cycle ?? 0) + 1 }));
const boxStyle = computed(() => ({
  width: `${props.node.width}px`,
  height: `${props.node.height}px`,
  '--matrix-cell': `${MATRIX_CELL}px`,
  '--matrix-name': `${props.node.matrix?.nameWidth ?? 0}px`,
  '--matrix-index': `${MATRIX_INDEX_WIDTH}px`,
  '--matrix-caption': `${MATRIX_CAPTION}px`,
  '--matrix-padding': `${MATRIX_PADDING}px`,
}));

const hoveredRow = ref<string>();
const positions = computed(() => new Map((matrix.value?.members ?? []).map((member, index) => [member.id, { index: index + 1, name: member.name }])));

function describeInfo(): string {
  const pair = props.pair;
  const rowId = hoveredRow.value ?? props.activeId;
  const from = positions.value.get(pair?.from ?? '');
  const to = positions.value.get(pair?.to ?? '');
  const row = positions.value.get(rowId ?? '');

  if (pair?.edge !== undefined && from !== undefined && to !== undefined) {
    return t('canvas.dependency.grid.infoCell', { row: from.index, from: from.name, column: to.index, to: to.name, count: pair.edge.count }, pair.edge.count);
  }

  return row === undefined ? '' : t('canvas.dependency.grid.infoRow', { row: row.index, name: row.name });
}

const infoText = computed(describeInfo);
const prefixText = computed(() => (matrix.value?.prefix ? t('canvas.dependency.grid.prefix', { prefix: matrix.value.prefix }) : ''));

function markRow(memberId: string | undefined): void {
  hoveredRow.value = memberId;
}

function removeRow(): void {
  hoveredRow.value = undefined;
}

const isPair = (cell: CycleMatrixCell) => props.pair?.from === cell.from && props.pair.to === cell.to;
const isCrossed = (cell: CycleMatrixCell) => props.activeId !== undefined && (cell.from === props.activeId || cell.to === props.activeId);

function describeRowClasses(memberId: string): Record<string, boolean> {
  return { lit: memberId === props.activeId || memberId === props.pair?.from };
}

function describeColumnClasses(memberId: string): Record<string, boolean> {
  return { lit: memberId === props.activeId || memberId === props.pair?.to };
}

function describeCellClasses(cell: CycleMatrixCell): Record<string, boolean> {
  return { filled: cell.edge !== undefined, violation: cell.edge?.violation === true, cut: cell.cut !== undefined, self: cell.from === cell.to, crossed: isCrossed(cell), current: isPair(cell) };
}

function describeCellTitle(cell: CycleMatrixCell): string | undefined {
  return cell.edge === undefined ? undefined : props.titles.get(`${cell.from}->${cell.to}`);
}

function describeCellFocus(cell: CycleMatrixCell): number | undefined {
  return cell.edge === undefined ? undefined : 0;
}

function emitPair(cell: CycleMatrixCell): void {
  if (cell.edge === undefined) {
    emit('leave');
  } else {
    emit('pair', cell);
  }
}

function emitLeave(): void {
  hoveredRow.value = undefined;
  emit('leave');
}
</script>

<template>
  <div v-if="matrix" class="dep-matrix" :style="boxStyle" @mouseleave="emitLeave">
    <table>
      <caption :title="t('canvas.dependency.matrix.hint')" aria-live="polite">
        <span class="caption-text">
          <span class="sr-only">{{ cycleName }}</span>
          <span v-if="infoText" class="info">{{ infoText }}</span>
          <template v-else>{{ t('canvas.dependency.matrix.caption') }}<span v-if="prefixText" class="prefix"> · {{ prefixText }}</span></template>
        </span>
      </caption>
      <thead>
        <tr>
          <td class="corner"></td>
          <th v-for="(member, index) in matrix.members" :key="member.id" scope="col" :class="describeColumnClasses(member.id)" :title="member.name">
            <span aria-hidden="true">{{ index + 1 }}</span><span class="sr-only">{{ member.name }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIndex) in matrix.users" :key="row.member.id">
          <th scope="row" tabindex="0" :class="describeRowClasses(row.member.id)" :title="row.member.name" @mouseenter="markRow(row.member.id)" @mouseleave="removeRow" @focus="markRow(row.member.id)" @blur="removeRow">
            <span class="index" aria-hidden="true">{{ rowIndex + 1 }}</span><MatrixRowName :name="row.member.short" /><span class="sr-only">{{ row.member.name }}</span>
          </th>
          <td
            v-for="cell in row.cells"
            :key="cell.to"
            :class="describeCellClasses(cell)"
            :title="describeCellTitle(cell)"
            :tabindex="describeCellFocus(cell)"
            @mouseenter="emitPair(cell)"
            @focus="emitPair(cell)"
            @blur="emitLeave"
          >{{ cell.edge?.count }}<span v-if="cell.cut" class="sr-only">{{ t('canvas.dependency.cycleBreak.mark') }}</span></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.dep-matrix {
  box-sizing: border-box;
  padding: var(--matrix-padding);
  border: 1px solid var(--card-edge);
  border-radius: 8px;
  background: var(--card);
  box-shadow: 0 1px 3px var(--shadow);
  color: var(--text);
}

table {
  border-collapse: collapse;
  table-layout: fixed;
}

caption {
  height: var(--matrix-caption);
  overflow: hidden;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 18px;
  text-align: left;
}

.caption-text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

caption .info {
  color: var(--ink);
}

caption .prefix {
  color: var(--faint);
}

th,
td {
  box-sizing: border-box;
  width: var(--matrix-cell);
  height: var(--matrix-cell);
  padding: 0;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

thead th {
  color: var(--faint);
  font-weight: 500;
}

tbody th {
  width: var(--matrix-name);
  max-width: var(--matrix-name);
  padding-right: var(--space-2);
  color: var(--text);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 15px;
  text-align: left;
}

.index {
  float: left;
  width: var(--matrix-index);
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

th.lit,
th.lit .index {
  color: var(--ink-strong);
}

tbody td {
  border: 1px solid var(--card-divider);
  color: var(--ink-strong);
  transition: background-color 0.15s ease;
}

td.crossed {
  background: color-mix(in srgb, var(--ink) 10%, var(--card));
}

td.self {
  background: var(--surface);
}

td.filled {
  background: color-mix(in srgb, var(--problem) 22%, var(--card));
  cursor: default;
}

td.filled.crossed {
  background: color-mix(in srgb, var(--problem) 42%, var(--card));
}

td.violation {
  background: var(--problem);
  color: var(--on-accent);
  font-weight: 600;
}

td.cut {
  outline: 2px dashed var(--problem);
  outline-offset: -4px;
  font-weight: 600;
}

td.violation.cut {
  outline-color: var(--on-accent);
}

td.current {
  outline: 2px solid var(--ink-strong);
  outline-offset: -2px;
}
</style>
