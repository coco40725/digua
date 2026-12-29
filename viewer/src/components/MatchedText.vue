<script setup lang="ts">
import { computed } from 'vue';
import { splitMatches } from '../filter/test-search';
import BreakableText from './BreakableText.vue';

const props = defineProps<{ text: string; query: string }>();
const parts = computed(() => splitMatches(props.text, props.query));
</script>

<template>
  <span><template v-for="(part, index) in parts" :key="index"><mark v-if="part.isMatch"><BreakableText :text="part.text" /></mark><BreakableText v-else :text="part.text" /></template></span>
</template>

<style scoped>
mark {
  border-radius: 2px;
  background: color-mix(in srgb, var(--accent) 28%, transparent);
  color: inherit;
}
</style>
