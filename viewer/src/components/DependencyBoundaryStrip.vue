<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { BoundaryItem } from '../filter/dependency-boundary';
import { BOUNDARY_ITEM, BOUNDARY_STRIP, describeBoundaryName, describeBoundaryTone } from '../layout/boundary-layout';
import type { PlacedDependencyNode } from '../layout/dependency-canvas';

const props = defineProps<{ node: PlacedDependencyNode; litKeys: ReadonlySet<string> }>();
const emit = defineEmits<{ hover: [item: BoundaryItem | undefined]; press: [item: BoundaryItem] }>();
const { t } = useI18n();
const strip = computed(() => props.node.strip);
const isUsers = computed(() => strip.value?.direction === 'users');
const label = computed(() => t(isUsers.value ? 'canvas.dependency.boundary.users' : 'canvas.dependency.boundary.used'));
const hint = computed(() => t(isUsers.value ? 'canvas.dependency.boundary.usersHint' : 'canvas.dependency.boundary.usedHint'));
const stripStyle = computed(() => ({
  width: `${props.node.width}px`,
  height: `${props.node.height}px`,
  '--strip-padding': `${BOUNDARY_STRIP.padding}px`,
  '--strip-label': `${BOUNDARY_STRIP.label}px`,
  '--item-height': `${BOUNDARY_ITEM.height}px`,
  '--item-gap': `${BOUNDARY_ITEM.gap}px`,
  '--item-padding': `${BOUNDARY_ITEM.padding}px`,
}));

const isPressable = (item: BoundaryItem) => item.unit !== undefined || item.external?.kind === 'database';
const describeTag = (item: BoundaryItem) => (isPressable(item) ? 'button' : 'span');
const describeElement = (item: BoundaryItem) => (isPressable(item) ? { type: 'button' } : { tabindex: 0 });

function describeItemTitle(item: BoundaryItem): string {
  const key = item.direction === 'users' ? 'canvas.dependency.boundary.itemUsers' : 'canvas.dependency.boundary.itemUsed';
  const count = item.insideIds.length;

  return t(key, { name: describeBoundaryName(item), count, refs: item.count }, count);
}

function describeItemClasses(item: BoundaryItem): Record<string, boolean> {
  return { [describeBoundaryTone(item)]: true, lit: props.litKeys.has(`${item.direction}:${item.id}`) };
}

function emitHover(item: BoundaryItem | undefined): void {
  emit('hover', item);
}

function emitLeave(): void {
  emit('hover', undefined);
}

function emitPress(item: BoundaryItem): void {
  if (isPressable(item)) {
    emit('press', item);
  }
}
</script>

<template>
  <section v-if="strip" class="dep-strip" :class="strip.direction" :style="stripStyle" :aria-label="label">
    <p class="label" :title="hint">{{ label }}</p>
    <ul>
      <li v-for="item in strip.entries" :key="item.id">
        <component
          :is="describeTag(item)"
          v-bind="describeElement(item)"
          class="item"
          :class="describeItemClasses(item)"
          :title="describeItemTitle(item)"
          :aria-label="describeItemTitle(item)"
          @mouseenter="emitHover(item)"
          @mouseleave="emitLeave"
          @focus="emitHover(item)"
          @blur="emitLeave"
          @click="emitPress(item)"
        >
          <span class="name">{{ describeBoundaryName(item) }}</span>
          <span class="count" aria-hidden="true">{{ item.insideIds.length }}</span>
        </component>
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
  height: var(--strip-label);
  margin: 0;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 18px;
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
  align-items: center;
  gap: var(--space-2);
  box-sizing: border-box;
  height: var(--item-height);
  padding: 0 var(--item-padding);
  border: 1px dashed var(--card-edge);
  border-radius: var(--radius-md);
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

button.item {
  cursor: pointer;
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
