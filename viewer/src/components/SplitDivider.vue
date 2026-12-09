<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{ measure: 'ratio' | 'trailing' | 'leading'; min: number; max: number; label: string }>();
const size = defineModel<number>({ required: true });
const divider = ref<HTMLElement>();
const KEY_STEPS = { ratio: 0.05, trailing: 24, leading: 24 };

function normalizeSize(value: number): number {
  return Math.min(props.max, Math.max(props.min, value));
}

function measurePointer(clientX: number, bounds: DOMRect, leadingEdge: number): number {
  if (props.measure === 'leading') {
    return clientX - leadingEdge;
  }

  return props.measure === 'ratio' ? (clientX - bounds.left) / bounds.width : bounds.right - clientX;
}

function startDrag(event: PointerEvent): void {
  const container = divider.value?.parentElement;

  if (!container) {
    return;
  }

  const bounds = container.getBoundingClientRect();
  const leadingEdge = divider.value?.previousElementSibling?.getBoundingClientRect().left ?? bounds.left;
  const applyPointer = (moveEvent: PointerEvent) => {
    size.value = normalizeSize(measurePointer(moveEvent.clientX, bounds, leadingEdge));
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
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];

  if (direction !== undefined) {
    const step = KEY_STEPS[props.measure] * (props.measure === 'trailing' ? -direction : direction);

    size.value = normalizeSize(size.value + step);
  }
}
</script>

<template>
  <div
    ref="divider"
    class="split-divider"
    role="separator"
    aria-orientation="vertical"
    :aria-label="label"
    tabindex="0"
    @pointerdown="startDrag"
    @keydown="applyArrowKey"
  />
</template>

<style scoped>
.split-divider {
  flex-shrink: 0;
  width: 6px;
  border-right: 1px solid var(--border);
  border-left: 1px solid var(--border);
  background: var(--surface);
  cursor: col-resize;
  transition: background-color 0.15s ease;
}

.split-divider:hover,
.split-divider:focus-visible {
  background: var(--accent-soft);
  border-color: var(--accent);
}
</style>
