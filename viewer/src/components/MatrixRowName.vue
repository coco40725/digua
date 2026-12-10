<script setup lang="ts">
import type { MatrixName } from '../layout/matrix-names';
import BreakableText from './BreakableText.vue';

defineProps<{ name: MatrixName }>();
</script>

<template>
  <span class="matrix-name"><BreakableText :text="name.body" /><span v-if="name.suffix" class="suffix">{{ name.suffix }}</span></span>
</template>

<style scoped>
.matrix-name {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: normal;
  word-break: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.suffix {
  color: var(--faint);
  font-size: 0.92em;
}
</style>
