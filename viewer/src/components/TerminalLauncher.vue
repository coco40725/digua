<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { shortenTerminalCommand } from '../terminal/terminal-display';
import type { TerminalPreset } from '../terminal/terminal-protocol';
import UiIcon from './UiIcon.vue';

type AgyEffort = 'low' | 'medium' | 'high';

const AGY_EFFORTS: readonly AgyEffort[] = ['low', 'medium', 'high'];

const props = defineProps<{
  presets: readonly TerminalPreset[];
  currentCommand?: string;
  canCancel?: boolean;
}>();

const emit = defineEmits<{
  start: [command: string];
  cancel: [];
}>();

const { t } = useI18n();
const customCommand = ref('');
const agyEffort = ref<AgyEffort>('low');

const installedAgents = computed(() => props.presets.filter((preset) => preset.id !== 'shell' && preset.installed));
const hasAgy = computed(() => installedAgents.value.some((preset) => preset.id === 'agy'));
const shellPreset = computed(() => props.presets.find((preset) => preset.id === 'shell'));
const cleanCurrent = computed(() => shortenTerminalCommand(props.currentCommand ?? ''));
const canSubmitCustom = computed(() => customCommand.value.trim() !== '');
const heading = computed(() => t(props.canCancel ? 'terminal.launcher.switchTitle' : 'terminal.launcher.title'));

function readProgram(command: string): string {
  return command.trim().split(/\s+/)[0] ?? '';
}

function resolvePresetCommand(preset: TerminalPreset): string {
  return preset.id === 'agy' ? `agy --effort ${agyEffort.value}` : preset.command;
}

function isCurrentPreset(preset: TerminalPreset): boolean {
  const current = readProgram(cleanCurrent.value);

  return current !== '' && current === readProgram(preset.command);
}

function selectPreset(preset: TerminalPreset): void {
  emit('start', resolvePresetCommand(preset));
}

function selectAgyEffort(effort: AgyEffort): void {
  agyEffort.value = effort;
}

function selectShell(): void {
  if (shellPreset.value !== undefined) {
    emit('start', shellPreset.value.command);
  }
}

function startCustom(): void {
  const trimmed = customCommand.value.trim();

  if (trimmed === '') return;

  emit('start', trimmed);
  customCommand.value = '';
}

function emitCancel(): void {
  emit('cancel');
}

const describeEffort = (effort: AgyEffort) => t(`terminal.launcher.effort.${effort}`);
</script>

<template>
  <div class="launcher">
    <div class="hero">
      <div class="hero-mark" aria-hidden="true"><UiIcon name="spark" :size="16" /></div>
      <div class="hero-copy">
        <h3>{{ heading }}</h3>
        <p class="hero-hint">{{ t('terminal.launcher.hint') }}</p>
      </div>
      <button v-if="canCancel" type="button" class="back-btn" @click="emitCancel">
        <UiIcon name="arrow-left" :size="12" />
        <span>{{ t('terminal.launcher.cancel') }}</span>
      </button>
    </div>

    <div class="capabilities" aria-hidden="true">
      <span class="cap-badge">{{ t('terminal.launcher.capCli') }}</span>
      <span class="cap-badge">{{ t('terminal.launcher.capContext') }}</span>
      <span class="cap-badge">{{ t('terminal.launcher.capSkill') }}</span>
    </div>

    <div v-if="installedAgents.length > 0" class="section">
      <p class="section-label">{{ t('terminal.launcher.detectedAgents') }}</p>
      <div v-if="hasAgy" class="effort-bar" role="group" :aria-label="t('terminal.launcher.effortLabel')">
        <span class="effort-label">{{ t('terminal.launcher.effortLabel') }}</span>
        <button
          v-for="effort in AGY_EFFORTS"
          :key="effort"
          type="button"
          class="effort-chip"
          :class="{ active: agyEffort === effort }"
          :aria-pressed="agyEffort === effort"
          @click="selectAgyEffort(effort)"
        >{{ describeEffort(effort) }}</button>
      </div>
      <button
        v-for="preset in installedAgents"
        :key="preset.id"
        type="button"
        class="option-card"
        :class="{ current: isCurrentPreset(preset) }"
        @click="selectPreset(preset)"
      >
        <span class="option-icon agent-icon"><UiIcon name="spark" :size="15" /></span>
        <span class="option-body">
          <span class="option-head">
            <span class="option-title">{{ preset.label }}</span>
            <span class="option-cmd">{{ resolvePresetCommand(preset) }}</span>
          </span>
          <span class="option-desc">{{ t('terminal.launcher.agentDesc') }}</span>
        </span>
        <span v-if="isCurrentPreset(preset)" class="current-pill">{{ t('terminal.launcher.current') }}</span>
        <UiIcon v-else class="option-arrow" name="arrow-right" :size="14" />
      </button>
    </div>
    <p v-else class="empty-agents">{{ t('terminal.launcher.noAgents') }}</p>

    <div v-if="shellPreset" class="section">
      <p class="section-label">{{ t('terminal.launcher.shellSection') }}</p>
      <button
        type="button"
        class="option-card"
        :class="{ current: isCurrentPreset(shellPreset) }"
        @click="selectShell"
      >
        <span class="option-icon"><UiIcon name="terminal" :size="15" /></span>
        <span class="option-body">
          <span class="option-head">
            <span class="option-title">{{ t('terminal.launcher.systemShell') }}</span>
            <span class="option-cmd">{{ shellPreset.command }}</span>
          </span>
          <span class="option-desc">{{ t('terminal.launcher.shellDesc') }}</span>
        </span>
        <span v-if="isCurrentPreset(shellPreset)" class="current-pill">{{ t('terminal.launcher.current') }}</span>
        <UiIcon v-else class="option-arrow" name="arrow-right" :size="14" />
      </button>
    </div>

    <form class="section" @submit.prevent="startCustom">
      <label class="section-label" for="digua-terminal-custom-cmd">{{ t('terminal.launcher.customLabel') }}</label>
      <div class="custom-bar">
        <input
          id="digua-terminal-custom-cmd"
          v-model="customCommand"
          type="text"
          class="custom-input"
          :placeholder="t('terminal.launcher.customPlaceholder')"
          autocomplete="off"
          spellcheck="false"
        >
        <button type="submit" class="start-btn" :disabled="!canSubmitCustom">{{ t('terminal.launcher.start') }}</button>
      </div>
    </form>
  </div>
</template>

<style scoped src="./terminal-launcher.css"></style>
