<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import StartLinkForm from './StartLinkForm.vue';

defineProps<{ linkBusy: boolean; linkError: string }>();
const emit = defineEmits<{ resolveLink: [link: string] }>();
const { t } = useI18n();
</script>

<template>
  <section class="welcome" aria-labelledby="welcome-heading">
    <h1 id="welcome-heading">{{ t('start.welcome.title') }}</h1>
    <p class="workspace-subtitle">{{ t('start.welcome.subtitle') }}</p>
    <StartLinkForm class="welcome-link" :busy="linkBusy" :error="linkError" @resolve="emit('resolveLink', $event)" />
  </section>
</template>
