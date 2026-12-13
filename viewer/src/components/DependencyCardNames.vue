<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { BoundaryDirection } from '../filter/dependency-boundary';
import { OUTSIDE_NAMES, describeBoundaryName, type CardOutside, type OutsideLine, type OutsideName, type OutsideRow } from '../layout/outside-names';
import { formatEdgeSelectionId } from '../view-data/dependency-edge-details';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ outside: CardOutside; expanded: boolean; litKey?: string; describeId: string }>();
const emit = defineEmits<{ toggle: []; pin: []; detail: [text: string] }>();
const { t } = useI18n();
const ICONS: Record<BoundaryDirection, 'arrow-up' | 'arrow-down'> = { users: 'arrow-up', used: 'arrow-down' };
const shownRows = computed(() => (props.expanded ? props.outside.fullRows : props.outside.shortRows));
const hidden = computed(() => props.outside.shortRows.reduce((sum, row) => sum + row.hidden, 0));
const namesStyle = computed(() => ({ top: `${props.outside.top}px`, '--name-line': `${OUTSIDE_NAMES.line}px`, '--name-gap': `${OUTSIDE_NAMES.gap}px`, '--row-gap': `${OUTSIDE_NAMES.rowGap}px`, '--names-padding': `${OUTSIDE_NAMES.padding}px` }));

function describeNameTitle(name: OutsideName): string {
  const key = name.link.item.direction === 'users' ? 'canvas.dependency.boundary.nameUsers' : 'canvas.dependency.boundary.nameUsed';

  return t(key, { name: describeBoundaryName(name.link.item), count: name.link.edge.count }, name.link.edge.count);
}

function describeNameClasses(name: OutsideName): Record<string, boolean> {
  return { violation: name.link.edge.violation === true, lit: props.litKey === name.key };
}

const EMPTY_LINE: OutsideLine = { names: [], span: 1 };
const listLines = (row: OutsideRow) => (row.lines.length === 0 ? [EMPTY_LINE] : row.lines);
const isMoreLine = (row: OutsideRow, index: number) => !props.expanded && row.hidden > 0 && index === listLines(row).length - 1;
const describeMore = (row: OutsideRow) => t('canvas.dependency.boundary.more', { count: row.hidden }, row.hidden);
const moreLabel = computed(() => t('canvas.dependency.boundary.moreLabel', { count: hidden.value }, hidden.value));
const showCollapse = computed(() => props.expanded && hidden.value > 0);

function describeSummary(direction: BoundaryDirection): string {
  const links = props.outside.fullRows.find((row) => row.direction === direction)?.lines.flatMap((line) => line.names) ?? [];
  const names = links.map(describeNameTitle).join(t('canvas.listSeparator'));

  if (links.length === 0) {
    return '';
  }

  return t(direction === 'users' ? 'canvas.dependency.boundary.cardUsers' : 'canvas.dependency.boundary.cardUsed', { names });
}

function emitToggle(): void {
  emit('toggle');
}

function emitDetail(name: OutsideName): void {
  emit('detail', formatEdgeSelectionId(name.link.edge.from, name.link.edge.to));
}

function emitPin(): void {
  emit('pin');
}
</script>

<template>
  <div class="names" :style="namesStyle" @click="emitPin">
    <div v-for="row in shownRows" :key="row.direction" class="name-row">
      <UiIcon :name="ICONS[row.direction]" :size="12" class="name-icon" />
      <div class="name-lines">
        <span v-for="(line, index) in listLines(row)" :key="index" class="name-line">
          <button v-for="name in line.names" :key="name.key" type="button" class="name" :class="describeNameClasses(name)" :title="describeNameTitle(name)" @click.stop="emitDetail(name)">{{ name.text }}</button>
          <button v-if="isMoreLine(row, index)" type="button" class="more" aria-expanded="false" :aria-label="moreLabel" @click.stop="emitToggle">{{ describeMore(row) }}</button>
        </span>
      </div>
    </div>
    <span v-if="showCollapse" class="name-row">
      <button type="button" class="more collapse" aria-expanded="true" @click.stop="emitToggle">{{ t('canvas.dependency.boundary.collapse') }}</button>
    </span>
    <span :id="describeId" class="sr-only">{{ describeSummary('users') }} {{ describeSummary('used') }}</span>
  </div>
</template>

<style scoped>
.names {
  position: absolute;
  right: 14px;
  left: 14px;
  display: flex;
  flex-direction: column;
  gap: var(--row-gap);
  padding-top: var(--names-padding);
  border-top: 1px solid var(--card-divider);
  cursor: pointer;
}

.name-row {
  display: flex;
  align-items: flex-start;
  min-width: 0;
  padding-left: 18px;
  position: relative;
}

.name-icon {
  position: absolute;
  top: 3px;
  left: 0;
  color: var(--faint);
}

.name-lines {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.name-line {
  display: flex;
  align-items: flex-start;
  gap: var(--name-gap);
  min-width: 0;
  min-height: var(--name-line);
  white-space: nowrap;
}

.name,
.more {
  min-width: 0;
  font: inherit;
  font-size: 12px;
  line-height: var(--name-line);
}

.name {
  white-space: normal;
  overflow-wrap: anywhere;
}

.name {
  margin: 0 -3px;
  padding: 0 3px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: var(--text);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.name.violation {
  color: var(--problem);
}

.name.lit {
  background: color-mix(in srgb, var(--ink) 16%, transparent);
  color: var(--ink-strong);
}

.name.violation.lit {
  background: color-mix(in srgb, var(--problem) 22%, transparent);
  color: var(--problem);
}

.more {
  flex-shrink: 0;
  height: var(--name-line);
  padding: 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--accent);
  font-weight: 500;
  line-height: calc(var(--name-line) - 2px);
  cursor: pointer;
}

.more:hover {
  background: var(--accent-soft);
}

.more:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}


@media (prefers-reduced-motion: reduce) {
  .name {
    transition: none;
  }
}
</style>
