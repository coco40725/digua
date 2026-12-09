<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { UntrustedRepository } from '../lib/start-page';

const props = defineProps<{ untrusted: UntrustedRepository | undefined; busy: boolean; error: string }>();
const emit = defineEmits<{ trust: []; dismiss: [] }>();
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
      <h2 id="trust-title">要信任這個 repo 嗎？</h2>
      <p class="code trust-path">{{ untrusted.path }}</p>
      <p>這個資料夾的擁有者不是你，git 為了安全不肯讀它。WSL 裡 C 槽、D 槽的檔案擁有者都是 root，所以常遇到。</p>
      <p>按「信任並加入」，digua 會替你執行下面這行，改的是你的全域 git 設定（<span class="code">~/.gitconfig</span>）。之後 git 在這個 repo 裡就不會再擋，只信任你自己的 repo。</p>
      <pre class="tool-message code">{{ command }}</pre>
      <p v-if="error" class="error" role="alert">信任失敗：{{ error }}</p>
      <div class="dialog-actions">
        <button type="button" class="secondary" :disabled="busy" @click="emit('dismiss')">取消</button>
        <button type="button" class="action" :disabled="busy" @click="emit('trust')">{{ busy ? '處理中…' : '信任並加入' }}</button>
      </div>
    </template>
  </dialog>
</template>

<style scoped src="./start-page.css"></style>
