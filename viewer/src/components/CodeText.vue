<script setup lang="ts">
import { computed } from 'vue';
import { splitCodeTokens, type CodeLanguage } from '../layout/code-tokens';

const props = defineProps<{ text: string; language?: CodeLanguage }>();
const tokens = computed(() => splitCodeTokens(props.text, props.language));
</script>

<template>
  <span class="code-text"><span v-for="(token, index) in tokens" :key="index" :class="`tok-${token.kind}`">{{ token.text }}</span></span>
</template>
