<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { BoundaryItem } from '../filter/dependency-boundary';
import { BOUNDARY_ITEM, BOUNDARY_STRIP, describeBoundaryTone, isBoundaryOpenable } from '../layout/boundary-layout';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';
import { describeBoundaryName, formatOutsideKey } from '../layout/outside-names';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ node: PlacedDependencyNode; litKeys: ReadonlySet<string>; dimmed: boolean; pinnedKey?: string; prefix?: string }>();
const emit = defineEmits<{ hover: [item: BoundaryItem | undefined]; pin: [item: BoundaryItem]; press: [item: BoundaryItem] }>();
const { t } = useI18n();
const strip = computed(() => props.node.strip);
const isUsers = computed(() => strip.value?.direction === 'users');
const label = computed(() => t(isUsers.value ? 'canvas.dependency.boundary.users' : 'canvas.dependency.boundary.used'));
const note = computed(() => t(isUsers.value ? 'canvas.dependency.boundary.usersNote' : 'canvas.dependency.boundary.usedNote'));
const prefixNote = computed(() => (props.prefix === undefined ? '' : t('canvas.dependency.boundary.prefix', { prefix: props.prefix })));
const stripStyle = computed(() => ({
  width: `${props.node.width}px`,
  height: `${props.node.height}px`,
  '--strip-padding': `${BOUNDARY_STRIP.padding}px`,
  '--strip-label': `${BOUNDARY_STRIP.label}px`,
  '--item-height': `${BOUNDARY_ITEM.height}px`,
  '--item-gap': `${BOUNDARY_ITEM.gap}px`,
  '--item-padding': `${BOUNDARY_ITEM.padding}px`,
  '--open-width': `${BOUNDARY_ITEM.open}px`,
}));

function describeItemLabel(item: BoundaryItem): string {
  const key = item.direction === 'users' ? 'canvas.dependency.boundary.itemUsers' : 'canvas.dependency.boundary.itemUsed';
  const count = item.insideIds.length;

  return t(key, { name: describeBoundaryName(item), count, refs: item.count }, count);
}

const describeOpenLabel = (item: BoundaryItem) => t('canvas.dependency.boundary.open', { name: describeBoundaryName(item) });
const isPinned = (item: BoundaryItem) => props.pinnedKey === formatOutsideKey(item);
const pinnedItem = computed(() => strip.value?.entries.find(isPinned));
const pinnedText = computed(() => (pinnedItem.value === undefined ? '' : describeItemLabel(pinnedItem.value)));

function describeItemClasses(item: BoundaryItem): Record<string, boolean> {
  const isLit = props.litKeys.has(formatOutsideKey(item));

  return { [describeBoundaryTone(item)]: true, lit: isLit, dimmed: props.dimmed && !isLit, pinned: isPinned(item) };
}

function emitHover(item: BoundaryItem | undefined): void {
  emit('hover', item);
}

function emitLeave(): void {
  emit('hover', undefined);
}

function emitPin(item: BoundaryItem): void {
  emit('pin', item);
}

function emitPress(item: BoundaryItem): void {
  emit('press', item);
}
</script>

<template>
  <section v-if="strip" class="dep-strip" :class="strip.direction" :style="stripStyle" :aria-label="label">
    <p class="label">
      <span>{{ label }}</span>
      <span v-if="pinnedText" class="note pinned-note" role="status">{{ pinnedText }}</span>
      <template v-else>
        <span class="note">{{ note }}</span>
        <span v-if="prefixNote" class="note">{{ prefixNote }}</span>
      </template>
    </p>
    <ul>
      <li v-for="item in strip.entries" :key="item.id" class="item" :class="describeItemClasses(item)" @mouseenter="emitHover(item)" @mouseleave="emitLeave" @focusin="emitHover(item)" @focusout="emitLeave">
        <button
          type="button"
          class="pick"
          :aria-pressed="isPinned(item)"
          :aria-label="describeItemLabel(item)"
          @click="emitPin(item)"
        >
          <span class="name">{{ describeBoundaryName(item) }}</span>
          <span class="count" aria-hidden="true">{{ item.insideIds.length }}</span>
        </button>
        <button v-if="isBoundaryOpenable(item)" type="button" class="open" :aria-label="describeOpenLabel(item)" @click="emitPress(item)">
          <UiIcon name="chevron-right" :size="14" />
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.dep-strip {
  box-sizing: border-box;
  padding: var(--strip-padding);
  border: 1px dashed var(--card-edge);
  border-radius: 10px;
  background: var(--surface);
}

.label {
  display: flex;
  gap: var(--space-3);
  height: var(--strip-label);
  margin: 0;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
}

.note {
  color: var(--faint);
  font-weight: 400;
}

.pinned-note {
  color: var(--ink);
}

ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--item-gap);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: inline-flex;
  box-sizing: border-box;
  height: var(--item-height);
  border: 1px dashed var(--card-edge);
  border-radius: var(--radius-md);
  background: var(--card);
  color: var(--ink);
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}

.item.dimmed {
  opacity: 0.25;
}

.pick,
.open {
  display: inline-flex;
  align-items: center;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.pick {
  gap: var(--space-2);
  padding: 0 var(--item-padding);
  font-size: var(--text-sm);
  font-weight: 500;
  white-space: nowrap;
}

.open {
  justify-content: center;
  width: var(--open-width);
  border-left: 1px solid var(--card-edge);
  color: var(--faint);
}

.open:hover {
  color: var(--accent);
}

.pick:focus-visible,
.open:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  border-radius: var(--radius-md);
}

.item.database {
  border-color: var(--database-line);
  background: var(--database-bg);
  color: var(--database-ink);
}

.item.external {
  border-color: var(--external-line);
  background: var(--external-bg);
  color: var(--external-ink);
}

.item:hover,
.item.lit {
  border-style: solid;
  border-color: var(--ink-strong);
  background: var(--card-hover);
  color: var(--ink-strong);
}

.item.pinned {
  border-style: solid;
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.count {
  color: var(--faint);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.item.lit .count,
.item:hover .count {
  color: var(--ink);
}

@media (prefers-reduced-motion: reduce) {
  .item {
    transition: none;
  }
}
</style>
