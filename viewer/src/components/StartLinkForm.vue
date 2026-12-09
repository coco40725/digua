<script setup lang="ts">
import { ref } from 'vue';

defineProps<{ busy: boolean; error: string }>();
const emit = defineEmits<{ resolve: [link: string] }>();
const typedLink = ref('');

function resolveTypedLink(): void {
  const link = typedLink.value.trim();

  if (link !== '') {
    emit('resolve', link);
  }
}
</script>

<template>
  <form class="link-form" @submit.prevent="resolveTypedLink">
    <label class="sr-only" for="merge-request-link">MR 連結</label>
    <input id="merge-request-link" v-model="typedLink" class="field code" type="url" placeholder="貼上 MR 連結，已合併的也可以" autocomplete="off" spellcheck="false">
    <button type="submit" class="action" :disabled="busy">{{ busy ? '讀取中…' : '讀取' }}</button>
    <p v-if="error" class="error link-error" role="alert">{{ error }}</p>
  </form>
</template>
