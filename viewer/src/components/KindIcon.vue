<script setup lang="ts">
import { KIND_WORDS, type IconName } from '../view-data/card-icons';

defineProps<{ name: IconName; size?: number }>();
</script>

<template>
  <span class="kind-word" aria-hidden="true">{{ KIND_WORDS[name] }}</span>
</template>

<style scoped>
.kind-word {
  flex-shrink: 0;
  font-family: var(--font-code);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1;
  text-transform: lowercase;
}
</style>
