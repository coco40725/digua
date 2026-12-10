<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import StartFolderPicker from './StartFolderPicker.vue';

defineProps<{ error: string; canCancel: boolean }>();
const emit = defineEmits<{ add: [path: string]; cancel: [] }>();
const { t } = useI18n();
const typedPath = ref('');

function addTypedPath(): void {
  const path = typedPath.value.trim();

  if (path !== '') {
    emit('add', path);
  }
}

function addPickedPath(path: string): void {
  emit('add', path);
}

function emitCancel(): void {
  emit('cancel');
}
</script>

<template>
  <section class="add-project" aria-labelledby="add-heading">
    <header class="workspace-header">
      <div class="workspace-title">
        <h1 id="add-heading">{{ t('start.addProject.title') }}</h1>
        <p class="workspace-subtitle">{{ t('start.addProject.subtitle') }}</p>
      </div>
      <button v-if="canCancel" type="button" class="secondary" @click="emitCancel">{{ t('start.addProject.cancel') }}</button>
    </header>
    <StartFolderPicker class="add-picker" @pick="addPickedPath" />
    <details class="paste-path">
      <summary><svg class="summary-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>{{ t('start.addProject.pastePath') }}</summary>
      <form class="path-form" @submit.prevent="addTypedPath">
        <label class="sr-only" for="repo-path">{{ t('start.addProject.pathLabel') }}</label>
        <input id="repo-path" v-model="typedPath" class="field code" type="text" :placeholder="t('start.addProject.pathPlaceholder')" autocomplete="off" spellcheck="false">
        <button type="submit" class="action">{{ t('start.addProject.add') }}</button>
      </form>
    </details>
    <p v-if="error" class="error" role="alert">{{ t('start.addProject.failed', { error }) }}</p>
  </section>
</template>
