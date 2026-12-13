<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ busy: boolean; locked?: boolean; error: string }>();
const emit = defineEmits<{ resolve: [link: string] }>();
const { t } = useI18n();
const typedLink = ref('');
const isDisabled = computed(() => props.busy || Boolean(props.locked));
const lockedTitle = computed(() => (props.locked ? t('start.page.analyzingLocked') : undefined));

function resolveTypedLink(): void {
  if (isDisabled.value) {
    return;
  }

  const link = typedLink.value.trim();

  if (link !== '') {
    emit('resolve', link);
  }
}

const submitLabel = computed(() => (props.busy ? t('start.linkForm.loading') : t('start.linkForm.submit')));
</script>

<template>
  <form class="link-form" @submit.prevent="resolveTypedLink">
    <label class="sr-only" for="merge-request-link">{{ t('start.linkForm.label') }}</label>
    <input id="merge-request-link" v-model="typedLink" class="field code" type="url" :placeholder="t('start.linkForm.placeholder')" :disabled="isDisabled" :title="lockedTitle" autocomplete="off" spellcheck="false">
    <button type="submit" class="action" :disabled="isDisabled" :title="lockedTitle">{{ submitLabel }}</button>
    <p v-if="error" class="error link-error" role="alert">{{ error }}</p>
  </form>
</template>
