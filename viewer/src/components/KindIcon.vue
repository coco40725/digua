<script setup lang="ts">
import { computed } from 'vue';
import { ICON_PATHS, type IconName } from '../lib/card-icons';

const props = defineProps<{ name: IconName; size?: number }>();
const paths = computed(() => ICON_PATHS[props.name]);
</script>

<template>
  <svg class="kind-icon" viewBox="0 0 16 16" :width="size ?? 14" :height="size ?? 14" aria-hidden="true">
    <path v-for="line in paths" :key="line" :d="line" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
.kind-icon {
  flex-shrink: 0;
}
</style>
