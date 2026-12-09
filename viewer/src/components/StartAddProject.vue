<script setup lang="ts">
import { ref } from 'vue';
import StartFolderPicker from './StartFolderPicker.vue';

defineProps<{ error: string; canCancel: boolean }>();
const emit = defineEmits<{ add: [path: string]; cancel: [] }>();
const typedPath = ref('');

function addTypedPath(): void {
  const path = typedPath.value.trim();

  if (path !== '') {
    emit('add', path);
  }
}
</script>

<template>
  <section class="add-project" aria-labelledby="add-heading">
    <header class="workspace-header">
      <div class="workspace-title">
        <h1 id="add-heading">加入專案</h1>
        <p class="workspace-subtitle">點資料夾往下走，找到標著 git 的 repo 按「選這個」。要找 C 槽、D 槽，用上面的捷徑。</p>
      </div>
      <button v-if="canCancel" type="button" class="secondary" @click="emit('cancel')">取消</button>
    </header>
    <StartFolderPicker class="add-picker" @pick="emit('add', $event)" />
    <details class="paste-path">
      <summary><svg class="summary-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>直接貼路徑</summary>
      <form class="path-form" @submit.prevent="addTypedPath">
        <label class="sr-only" for="repo-path">repo 的完整路徑</label>
        <input id="repo-path" v-model="typedPath" class="field code" type="text" placeholder="例如 /home/me/shop" autocomplete="off" spellcheck="false">
        <button type="submit" class="action">加入</button>
      </form>
    </details>
    <p v-if="error" class="error" role="alert">加不進來：{{ error }}</p>
  </section>
</template>
