<script setup lang="ts">
import type { MatrixName } from '../layout/matrix-names';
import BreakableText from './BreakableText.vue';

defineProps<{ name: MatrixName }>();
</script>

<template>
  <span class="matrix-name"><span v-if="name.head" class="head">{{ name.head }}</span><BreakableText :text="name.body" /><span v-if="name.suffix" class="suffix">{{ name.suffix }}</span></span>
</template>

<style scoped>
.matrix-name {
  display: block;
  overflow-wrap: anywhere;
}

.head,
.suffix {
  color: var(--faint);
}

.suffix {
  font-size: 0.92em;
}
</style>
