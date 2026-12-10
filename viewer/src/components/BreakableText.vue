<script setup lang="ts">
import { computed } from 'vue';
import { splitAtWordBreaks } from '../layout/code-text';

const props = defineProps<{ text: string }>();
const parts = computed(() => splitAtWordBreaks(props.text));
</script>

<template>
  <span><template v-for="(part, index) in parts" :key="index">{{ part }}<wbr /></template></span>
</template>
