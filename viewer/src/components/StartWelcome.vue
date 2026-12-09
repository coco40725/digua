<script setup lang="ts">
import StartLinkForm from './StartLinkForm.vue';

defineProps<{ linkBusy: boolean; linkError: string }>();
const emit = defineEmits<{ resolveLink: [link: string] }>();
</script>

<template>
  <section class="welcome" aria-labelledby="welcome-heading">
    <h1 id="welcome-heading">選一個專案</h1>
    <p class="workspace-subtitle">從左邊挑一個用過的專案，看它的系統架構或 MR；手上有 MR 連結的話，直接貼在下面，digua 會自己找到專案。</p>
    <StartLinkForm class="welcome-link" :busy="linkBusy" :error="linkError" @resolve="emit('resolveLink', $event)" />
  </section>
</template>
