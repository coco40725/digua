<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { groupSetupChecks, type SetupCheck, type SetupSection } from '../start/setup-checks';
import StartSetupRow from './StartSetupRow.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ open: boolean; checks: readonly SetupCheck[] }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const dialog = ref<HTMLDialogElement>();
const sections = computed(() => groupSetupChecks(props.checks));

function applyOpenState(): void {
  if (props.open && !dialog.value?.open) {
    dialog.value?.showModal();
  } else if (!props.open && dialog.value?.open) {
    dialog.value.close();
  }
}

watch(() => props.open, applyOpenState);
onMounted(applyOpenState);

function emitClose(): void {
  emit('close');
}

function closeBackdrop(event: MouseEvent): void {
  if (event.target === dialog.value) {
    emit('close');
  }
}

function describeSection(kind: SetupSection['kind']): string {
  return kind === 'core' ? t('start.setupPanel.sectionCore') : t('start.setupPanel.sectionLanguages');
}
</script>

<template>
  <dialog ref="dialog" class="setup-dialog" aria-labelledby="setup-dialog-title" @cancel.prevent="emitClose" @click="closeBackdrop">
    <header v-if="open" class="setup-head">
      <h2 id="setup-dialog-title">{{ t('start.setupPanel.title') }}</h2>
      <button type="button" class="setup-close" :aria-label="t('start.setupPanel.close')" :title="t('start.setupPanel.close')" @click="emitClose">
        <UiIcon name="close" :size="14" />
      </button>
    </header>
    <div v-if="open" class="setup-body">
      <section v-for="section in sections" :key="section.kind" class="setup-group">
        <h3 class="group-title">{{ describeSection(section.kind) }}</h3>
        <ul class="group-list">
          <StartSetupRow v-for="check in section.checks" :key="check.id" :check="check" />
        </ul>
      </section>
    </div>
  </dialog>
</template>

<style scoped>
.setup-dialog {
  width: min(560px, calc(100vw - 32px));
  max-height: min(82vh, 640px);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 20px 48px var(--shadow);
}

.setup-dialog[open] {
  display: flex;
  flex-direction: column;
}

.setup-dialog::backdrop {
  background: color-mix(in srgb, var(--bg) 72%, transparent);
}

.setup-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--border);
}

.setup-head h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-md);
  font-weight: 600;
}

.setup-close {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.setup-close:hover {
  background: var(--card-hover);
  color: var(--ink-strong);
}

.setup-close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.setup-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--space-4);
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-4) var(--space-5) var(--space-5);
}

.group-title {
  margin: 0 0 var(--space-2);
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
}

.group-list {
  margin: 0;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--card);
  list-style: none;
}
</style>
