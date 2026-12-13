<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import StartLinkForm from './StartLinkForm.vue';

defineProps<{ locked?: boolean; linkBusy: boolean; linkError: string }>();
const emit = defineEmits<{ resolveLink: [link: string] }>();
const { t } = useI18n();

function emitResolveLink(link: string): void {
  emit('resolveLink', link);
}
</script>

<template>
  <section class="welcome" aria-labelledby="welcome-heading">
    <h1 id="welcome-heading">{{ t('start.welcome.title') }}</h1>
    <p class="workspace-subtitle">{{ t('start.welcome.subtitle') }}</p>
    <StartLinkForm class="welcome-link" :busy="linkBusy" :locked="locked" :error="linkError" @resolve="emitResolveLink" />
  </section>
</template>
