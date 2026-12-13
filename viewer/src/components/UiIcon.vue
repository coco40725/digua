<script setup lang="ts">
export type UiIconName = 'chevron-right' | 'chevron-down' | 'chevron-up' | 'chevron-left' | 'close' | 'arrow-right' | 'fit' | 'copy' | 'more' | 'level-down' | 'plus' | 'minus' | 'eye' | 'eye-off' | 'dock-right' | 'dock-bottom' | 'restart' | 'arrow-left' | 'arrow-up' | 'arrow-down' | 'external' | 'terminal' | 'spark';

const STROKES: Record<UiIconName, string[]> = {
  'chevron-right': ['M6 3.5L10.5 8L6 12.5'],
  'chevron-down': ['M3.5 6L8 10.5L12.5 6'],
  'chevron-up': ['M3.5 10L8 5.5L12.5 10'],
  'chevron-left': ['M10 3.5L5.5 8L10 12.5'],
  close: ['M4 4l8 8', 'M12 4l-8 8'],
  'arrow-right': ['M2.5 8h11', 'M9.5 4l4 4l-4 4'],
  fit: ['M2 6V2h4', 'M10 2h4v4', 'M14 10v4h-4', 'M6 14H2v-4'],
  copy: ['M5.5 5.5h7v7h-7z', 'M3.5 10.5v-7h7'],
  more: ['M3.5 8h.01', 'M8 8h.01', 'M12.5 8h.01'],
  'level-down': ['M5 3v6.5h7', 'M9.5 7L12 9.5L9.5 12'],
  plus: ['M8 3.5v9', 'M3.5 8h9'],
  minus: ['M3.5 8h9'],
  eye: ['M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z', 'M8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z'],
  'eye-off': ['M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z', 'M8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z', 'M2.5 2.5l11 11'],
  'dock-right': ['M2 3.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5z', 'M9.5 2v12'],
  'dock-bottom': ['M2 3.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5z', 'M2 9.5h12'],
  restart: ['M13 8a5 5 0 1 1-1.5-3.55', 'M13 2.5v3h-3'],
  'arrow-left': ['M13.5 8h-11', 'M6.5 4l-4 4l4 4'],
  'arrow-up': ['M8 13.5v-11', 'M4 6.5l4-4l4 4'],
  'arrow-down': ['M8 2.5v11', 'M4 9.5l4 4l4-4'],
  external: ['M9 2.5h4.5V7', 'M13.5 2.5L7.5 8.5', 'M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3'],
  terminal: ['M2.5 3.5a1.5 1.5 0 0 1 1.5-1.5h8a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z', 'M5 6.5l2 1.8l-2 1.7', 'M8.5 10h2.5'],
  spark: ['M8 2l1.4 4.1L13.5 7.5l-4.1 1.4L8 13l-1.4-4.1L2.5 7.5l4.1-1.4z'],
};

withDefaults(defineProps<{ name: UiIconName; size?: number }>(), { size: 14 });
</script>

<template>
  <svg class="ui-icon" viewBox="0 0 16 16" :width="size" :height="size" aria-hidden="true" focusable="false">
    <path v-for="stroke in STROKES[name]" :key="stroke" :d="stroke" />
  </svg>
</template>

<style scoped>
.ui-icon {
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -2px;
}
</style>
