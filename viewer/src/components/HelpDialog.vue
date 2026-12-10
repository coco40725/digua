<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTerminalDockContext } from '../composables/useTerminalDock';

const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const { t } = useI18n();
const terminal = useTerminalDockContext();

onMounted(() => dialog.value?.showModal());

function emitClose(): void {
  emit('close');
}
</script>

<template>
  <dialog ref="dialog" class="help-dialog" @close="emitClose">
    <h2>{{ t('shell.help.title') }}</h2>
    <ul>
      <li>{{ t('shell.help.modes') }}</li>
      <li>{{ t('shell.help.routes') }}</li>
      <li>{{ t('shell.help.paths') }}</li>
      <li>{{ t('shell.help.files') }}</li>
      <li>{{ t('shell.help.selection') }}</li>
      <li>{{ t('shell.help.details') }}</li>
      <i18n-t keypath="shell.help.shortcuts" tag="li">
        <template #search><kbd>/</kbd></template>
        <template #fullCanvas><kbd>F</kbd></template>
        <template #clear><kbd>Esc</kbd></template>
      </i18n-t>
      <i18n-t v-if="terminal.available.value" keypath="terminal.help.shortcut" tag="li">
        <template #toggle><kbd>Ctrl</kbd>+<kbd>`</kbd></template>
      </i18n-t>
      <li>{{ t('shell.help.limits') }}</li>
    </ul>
    <form method="dialog">
      <button>{{ t('shell.help.close') }}</button>
    </form>
  </dialog>
</template>

<style scoped>
.help-dialog {
  max-width: 520px;
  padding: 20px 24px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--ink);
}

.help-dialog::backdrop {
  background: var(--backdrop);
}

h2 {
  margin: 0 0 8px;
  font-size: var(--text-lg);
}

ul {
  padding-left: 18px;
  color: var(--text);
  line-height: 1.7;
}

kbd {
  padding: 0 4px;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  font-family: var(--font-code);
}

form {
  text-align: right;
}

button {
  height: 30px;
  padding: 0 14px;
  border: 0;
  border-radius: 6px;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
  cursor: pointer;
}
</style>
