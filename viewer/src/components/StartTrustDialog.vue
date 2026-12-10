<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { UntrustedRepository } from '../start/start-page';

const props = defineProps<{ untrusted: UntrustedRepository | undefined; busy: boolean; error: string }>();
const emit = defineEmits<{ trust: []; dismiss: [] }>();
const { t } = useI18n();
const dialog = ref<HTMLDialogElement>();
const command = computed(() => `git config --global --add safe.directory ${props.untrusted?.path ?? ''}`);

function applyOpenState(): void {
  if (props.untrusted && !dialog.value?.open) {
    dialog.value?.showModal();
  } else if (!props.untrusted && dialog.value?.open) {
    dialog.value.close();
  }
}

watch(() => props.untrusted, applyOpenState);
onMounted(applyOpenState);
</script>

<template>
  <dialog ref="dialog" class="trust-dialog" aria-labelledby="trust-title" @cancel.prevent="emit('dismiss')">
    <template v-if="untrusted">
      <h2 id="trust-title">{{ t('start.trustDialog.title') }}</h2>
      <p class="code trust-path">{{ untrusted.path }}</p>
      <p>{{ t('start.trustDialog.reason') }}</p>
      <i18n-t keypath="start.trustDialog.explain" tag="p">
        <template #file><span class="code">~/.gitconfig</span></template>
      </i18n-t>
      <pre class="tool-message code">{{ command }}</pre>
      <p v-if="error" class="error" role="alert">{{ t('start.trustDialog.failed', { error }) }}</p>
      <div class="dialog-actions">
        <button type="button" class="secondary" :disabled="busy" @click="emit('dismiss')">{{ t('start.trustDialog.cancel') }}</button>
        <button type="button" class="action" :disabled="busy" @click="emit('trust')">{{ busy ? t('start.trustDialog.busy') : t('start.trustDialog.confirm') }}</button>
      </div>
    </template>
  </dialog>
</template>
