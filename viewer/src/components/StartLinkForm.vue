<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

defineProps<{ busy: boolean; error: string }>();
const emit = defineEmits<{ resolve: [link: string] }>();
const { t } = useI18n();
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
    <label class="sr-only" for="merge-request-link">{{ t('start.linkForm.label') }}</label>
    <input id="merge-request-link" v-model="typedLink" class="field code" type="url" :placeholder="t('start.linkForm.placeholder')" autocomplete="off" spellcheck="false">
    <button type="submit" class="action" :disabled="busy">{{ busy ? t('start.linkForm.loading') : t('start.linkForm.submit') }}</button>
    <p v-if="error" class="error link-error" role="alert">{{ error }}</p>
  </form>
</template>
