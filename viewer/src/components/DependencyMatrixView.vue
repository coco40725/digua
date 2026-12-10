<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, nextTick, ref, watch } from 'vue';
import { useDependencyText } from '../composables/useDependencyText';
import { useReviewContext } from '../composables/useReviewState';
import type { DependencyLevelView } from '../filter/dependency-level';
import { describeBoundaryTone } from '../layout/boundary-layout';
import { MATRIX_GRID, buildDependencyMatrix, findNextCell, type MatrixCell, type MatrixHeader, type MatrixStep } from '../layout/dependency-matrix';
import DependencyMatrixDetail from './DependencyMatrixDetail.vue';
import MatrixRowName from './MatrixRowName.vue';

interface MatrixHover {
  row?: number;
  column?: number;
}

const props = defineProps<{ level: DependencyLevelView; selectedIds: ReadonlySet<string>; locatedId?: string; locateTick: number }>();
const emit = defineEmits<{ open: [header: MatrixHeader] }>();
const { t } = useI18n();
const text = useDependencyText(useReviewContext().report, computed(() => props.level));
const CELL = MATRIX_GRID.cell;
const MAX_SHOWN = 99;
const STEPS: Readonly<Record<string, MatrixStep>> = { ArrowRight: 'right', ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up' };
const matrix = computed(() => buildDependencyMatrix(props.level));
const hover = ref<MatrixHover>({});
const openedKey = ref<string>();
const activeKey = ref<string>();
const scroller = ref<HTMLElement>();
const cellsByPosition = computed(() => new Map(matrix.value.cells.map((cell) => [`${cell.row}:${cell.column}`, cell])));
const opened = computed(() => matrix.value.cells.find((cell) => cell.key === openedKey.value));
const tabKey = computed(() => activeKey.value ?? matrix.value.cells[0]?.key);
const located = computed(() => matrix.value.rowHeaders.find((header) => header.id === props.locatedId && header.card !== undefined)?.index);
const sheetStyle = computed(() => ({
  '--cell': `${CELL}px`,
  '--row': `${matrix.value.rowHeight}px`,
  '--row-header': `${matrix.value.rowHeaderWidth}px`,
  '--label-width': `${MATRIX_GRID.labelWidth}px`,
  '--column-header': `${MATRIX_GRID.columnHeader}px`,
  '--body-width': `${matrix.value.columnHeaders.length * CELL}px`,
  '--body-height': `${matrix.value.rowHeaders.length * matrix.value.rowHeight}px`,
  '--inside-x': `${matrix.value.insideCount * CELL}px`,
  '--inside-y': `${matrix.value.insideCount * matrix.value.rowHeight}px`,
}));

const measureLeft = (index: number) => `${index * CELL}px`;
const measureTop = (index: number) => `${index * matrix.value.rowHeight}px`;
const describeCount = (cell: MatrixCell) => (cell.edge.count > MAX_SHOWN ? `${MAX_SHOWN}+` : String(cell.edge.count));
const isInside = (index: number) => index < matrix.value.insideCount;
const describeTabIndex = (cell: MatrixCell) => (cell.key === tabKey.value ? 0 : -1);
const isLitRow = (index: number) => hover.value.row === index || located.value === index || (hover.value.column === index && isInside(index));
const isLitColumn = (index: number) => hover.value.column === index || located.value === index || (hover.value.row === index && isInside(index));
const describeRow = (header: MatrixHeader) => t('canvas.dependency.grid.infoRow', { row: header.label, name: header.name.full });
const describeColumn = (header: MatrixHeader) => t('canvas.dependency.grid.infoColumn', { column: header.label, name: header.name.full });

function describeHeaderClasses(header: MatrixHeader, lit: boolean): Record<string, boolean> {
  const unitId = header.card?.unit.id ?? header.item?.unit?.id;

  return { [describeBoundaryTone(header.item)]: true, outside: header.card === undefined, lit, selected: unitId !== undefined && props.selectedIds.has(`class:${unitId}`) };
}

function describeCellLabel(cell: MatrixCell): string {
  const from = matrix.value.rowHeaders[cell.row];
  const to = matrix.value.columnHeaders[cell.column];

  return t('canvas.dependency.grid.infoCell', { row: from?.label, from: from?.name.full, column: to?.label, to: to?.name.full, count: cell.edge.count }, cell.edge.count);
}

function describeHovered(row: number | undefined, column: number | undefined): string {
  const rowHeader = row === undefined ? undefined : matrix.value.rowHeaders[row];
  const columnHeader = column === undefined ? undefined : matrix.value.columnHeaders[column];
  const parts = [rowHeader === undefined ? '' : describeRow(rowHeader), columnHeader === undefined ? '' : describeColumn(columnHeader)].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : t('canvas.dependency.grid.infoIdle');
}

const infoText = computed(() => {
  const { row, column } = hover.value;
  const cell = cellsByPosition.value.get(`${row}:${column}`);

  return cell === undefined ? describeHovered(row, column) : describeCellLabel(cell);
});

function markPointerCell(event: MouseEvent): void {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();

  hover.value = { row: Math.floor((event.clientY - box.top) / matrix.value.rowHeight), column: Math.floor((event.clientX - box.left) / CELL) };
}

function markHeader(axis: keyof MatrixHover, index: number | undefined): void {
  hover.value = { [axis]: index };
}

function removeHover(): void {
  hover.value = {};
}

function openCell(cell: MatrixCell): void {
  activeKey.value = cell.key;
  openedKey.value = cell.key;
}

function closeDetail(): void {
  openedKey.value = undefined;
}

function focusCell(cell: MatrixCell): void {
  activeKey.value = cell.key;
  hover.value = { row: cell.row, column: cell.column };
}

async function moveFocus(event: KeyboardEvent, cell: MatrixCell): Promise<void> {
  const step = STEPS[event.key];
  const next = step === undefined ? undefined : findNextCell(matrix.value.cells, cell, step);

  if (next === undefined) {
    return;
  }

  event.preventDefault();
  activeKey.value = next.key;
  await nextTick();
  scroller.value?.querySelector<HTMLElement>(`[data-index="${matrix.value.cells.indexOf(next)}"]`)?.focus();
}

function emitOpen(header: MatrixHeader): void {
  emit('open', header);
}

async function showLocated(): Promise<void> {
  await nextTick();

  if (located.value !== undefined) {
    scroller.value?.scrollTo({ top: Math.max(0, (located.value - 4) * matrix.value.rowHeight), left: Math.max(0, (located.value - 4) * CELL) });
  }
}

watch(() => [props.locatedId, props.locateTick, props.level], () => void showLocated(), { immediate: true });
watch(() => props.level, () => {
  openedKey.value = undefined;
  activeKey.value = undefined;
  hover.value = {};
});
</script>

<template>
  <div class="matrix-area">
    <p class="matrix-info" aria-live="polite">
      <span class="caption" :title="t('canvas.dependency.grid.hint')">{{ t('canvas.dependency.grid.caption') }}</span>
      <span v-if="matrix.prefix" class="prefix">{{ t('canvas.dependency.grid.prefix', { prefix: matrix.prefix }) }}</span>
      <span class="hovered">{{ infoText }}</span>
    </p>
    <div ref="scroller" class="matrix-scroll">
      <div class="sheet" :style="sheetStyle">
        <div class="corner" :title="t('canvas.dependency.grid.hint')"></div>
        <div class="column-heads">
          <button
            v-for="header in matrix.columnHeaders"
            :key="header.id"
            type="button"
            class="column-head"
            :class="describeHeaderClasses(header, isLitColumn(header.index))"
            :style="{ left: measureLeft(header.index) }"
            :title="describeColumn(header)"
            :aria-label="describeColumn(header)"
            @mouseenter="markHeader('column', header.index)"
            @focus="markHeader('column', header.index)"
            @mouseleave="removeHover"
            @click="emitOpen(header)"
          >{{ header.label }}</button>
        </div>
        <div class="row-heads">
          <button
            v-for="header in matrix.rowHeaders"
            :key="header.id"
            type="button"
            class="row-head"
            :class="describeHeaderClasses(header, isLitRow(header.index))"
            :style="{ top: measureTop(header.index) }"
            :title="describeRow(header)"
            @mouseenter="markHeader('row', header.index)"
            @focus="markHeader('row', header.index)"
            @mouseleave="removeHover"
            @click="emitOpen(header)"
          >
            <span class="label">{{ header.label }}</span>
            <MatrixRowName :name="header.name" />
          </button>
        </div>
        <div class="body" @mousemove="markPointerCell" @mouseleave="removeHover">
          <div v-if="hover.row !== undefined" class="band row-band" :style="{ top: measureTop(hover.row) }"></div>
          <div v-if="hover.column !== undefined" class="band column-band" :style="{ left: measureLeft(hover.column) }"></div>
          <div v-if="located !== undefined" class="band row-band located" :style="{ top: measureTop(located) }"></div>
          <div v-for="index in matrix.insideCount" :key="index" class="diagonal" :style="{ left: measureLeft(index - 1), top: measureTop(index - 1) }"></div>
          <div class="divider vertical"></div>
          <div class="divider horizontal"></div>
          <button
            v-for="(cell, index) in matrix.cells"
            :key="cell.key"
            type="button"
            class="cell"
            :class="[cell.tone, { current: cell.key === openedKey }]"
            :style="{ left: measureLeft(cell.column), top: measureTop(cell.row) }"
            :data-index="index"
            :tabindex="describeTabIndex(cell)"
            :aria-label="describeCellLabel(cell)"
            :title="text.describeCellTitle(cell.edge)"
            @focus="focusCell(cell)"
            @keydown="moveFocus($event, cell)"
            @click="openCell(cell)"
          >{{ describeCount(cell) }}</button>
        </div>
      </div>
    </div>
    <DependencyMatrixDetail v-if="opened" :cell="opened" :from="matrix.rowHeaders[opened.row]" :to="matrix.columnHeaders[opened.column]" @open="emitOpen" @close="closeDetail" />
  </div>
</template>

<style scoped src="./dependency-matrix.css"></style>
