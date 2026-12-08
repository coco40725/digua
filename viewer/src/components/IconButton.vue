<script setup lang="ts">
import UiIcon, { type UiIconName } from './UiIcon.vue';

withDefaults(defineProps<{ icon: UiIconName; label: string; size?: number }>(), { size: 12 });
</script>

<template>
  <button type="button" :aria-label="label">
    <UiIcon :name="icon" :size="size" />
  </button>
</template>
