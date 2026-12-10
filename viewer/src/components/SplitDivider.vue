<script setup lang="ts">
import { computed, ref } from 'vue';

const props = withDefaults(defineProps<{ measure: 'ratio' | 'trailing' | 'leading'; min: number; max: number; label: string; orientation?: 'vertical' | 'horizontal' }>(), { orientation: 'vertical' });
const size = defineModel<number>({ required: true });
const divider = ref<HTMLElement>();
const KEY_STEPS = { ratio: 0.05, trailing: 24, leading: 24 };
const horizontal = computed(() => props.orientation === 'horizontal');

interface Span {
  start: number;
  end: number;
}

function normalizeSize(value: number): number {
  return Math.min(props.max, Math.max(props.min, value));
}

function measureSpan(bounds: DOMRect): Span {
  return horizontal.value ? { start: bounds.top, end: bounds.bottom } : { start: bounds.left, end: bounds.right };
}

function measurePointer(position: number, bounds: Span, leadingEdge: number): number {
  if (props.measure === 'leading') {
    return position - leadingEdge;
  }

  return props.measure === 'ratio' ? (position - bounds.start) / (bounds.end - bounds.start) : bounds.end - position;
}

function startDrag(event: PointerEvent): void {
  const container = divider.value?.parentElement;

  if (!container) {
    return;
  }

  const bounds = measureSpan(container.getBoundingClientRect());
  const previous = divider.value?.previousElementSibling?.getBoundingClientRect();
  const leadingEdge = previous === undefined ? bounds.start : measureSpan(previous).start;
  const applyPointer = (moveEvent: PointerEvent) => {
    size.value = normalizeSize(measurePointer(horizontal.value ? moveEvent.clientY : moveEvent.clientX, bounds, leadingEdge));
  };
  const removeListeners = () => {
    window.removeEventListener('pointermove', applyPointer);
    window.removeEventListener('pointerup', removeListeners);
  };

  event.preventDefault();
  window.addEventListener('pointermove', applyPointer);
  window.addEventListener('pointerup', removeListeners);
}

function applyArrowKey(event: KeyboardEvent): void {
  const keys: Record<string, number> = horizontal.value ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
  const direction = keys[event.key];

  if (direction !== undefined) {
    const step = KEY_STEPS[props.measure] * (props.measure === 'trailing' ? -direction : direction);

    event.preventDefault();
    size.value = normalizeSize(size.value + step);
  }
}
</script>

<template>
  <div
    ref="divider"
    class="split-divider"
    :class="orientation"
    role="separator"
    :aria-orientation="orientation"
    :aria-label="label"
    tabindex="0"
    @pointerdown="startDrag"
    @keydown="applyArrowKey"
  />
</template>

<style scoped>
.split-divider {
  flex-shrink: 0;
  background: var(--surface);
  transition: background-color 0.15s ease;
}

.split-divider.vertical {
  width: 6px;
  border-right: 1px solid var(--border);
  border-left: 1px solid var(--border);
  cursor: col-resize;
}

.split-divider.horizontal {
  height: 6px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  cursor: row-resize;
}

.split-divider:hover,
.split-divider:focus-visible {
  background: var(--accent-soft);
  border-color: var(--accent);
}
</style>
