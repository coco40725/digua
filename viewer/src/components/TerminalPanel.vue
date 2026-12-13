<script setup lang="ts">
import '@xterm/xterm/css/xterm.css';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { TerminalDockSide } from '../composables/useLayoutPrefs';
import { useTerminalDockContext } from '../composables/useTerminalDock';
import { useTerminalScreen } from '../composables/useTerminalScreen';
import { describeDirectoryName, describeTerminalCommand } from '../terminal/terminal-display';
import type { TerminalPreset } from '../terminal/terminal-protocol';
import { describeTerminalStatus, needsReloadHint, readExitFailure } from '../terminal/terminal-status';
import DetailToggle from './DetailToggle.vue';
import IconButton from './IconButton.vue';
import TerminalLauncher from './TerminalLauncher.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const { t } = useI18n();
const dock = useTerminalDockContext();
const host = ref<HTMLElement>();
const switcherOpen = ref(false);
const state = dock.session.state;
const status = computed(() => describeTerminalStatus(state.value));
const launch = computed(() => (state.value.status === 'connected' || state.value.status === 'exited' ? state.value : undefined));
const presets = computed<readonly TerminalPreset[]>(() => (
  state.value.status === 'choosing' || state.value.status === 'connected' || state.value.status === 'exited'
    ? state.value.presets
    : []
));
const activeCommand = computed(() => (launch.value ? describeTerminalCommand(launch.value.command, presets.value) : undefined));
const sessionIcon = computed((): UiIconName => (activeCommand.value?.isAgent ? 'spark' : 'terminal'));
const switcherChevron = computed((): UiIconName => (switcherOpen.value ? 'chevron-up' : 'chevron-down'));
const showLauncher = computed(() => state.value.status === 'choosing' || switcherOpen.value);
const canSwitch = computed(() => state.value.status === 'connected' || state.value.status === 'exited');
const reloadHint = computed(() => needsReloadHint(state.value));
const failure = computed(() => readExitFailure(state.value));
const statusText = computed(() => t(`terminal.status.${status.value.phrase}`, status.value.values));
const lastError = computed(() => dock.session.lastError.value ?? undefined);
const showContextBar = computed(() => !showLauncher.value && launch.value !== undefined);
const directoryShort = computed(() => (launch.value?.directory ? describeDirectoryName(launch.value.directory) : undefined));
const directoryFull = computed(() => launch.value?.directory ?? undefined);
const showCommandEcho = computed(() => activeCommand.value !== undefined && activeCommand.value.command !== activeCommand.value.label);
const sides: { side: TerminalDockSide; icon: UiIconName; label: string }[] = [
  { side: 'right', icon: 'dock-right', label: t('terminal.panel.dockRight') },
  { side: 'bottom', icon: 'dock-bottom', label: t('terminal.panel.dockBottom') },
];

const { hasSelection, copied, writeTerminalClipboard } = useTerminalScreen(host, dock);
const isCopyHighlighted = computed(() => hasSelection.value || copied.value);

const copyLabel = computed(() => {
  if (copied.value) return t('terminal.panel.copied');

  return t(hasSelection.value ? 'terminal.panel.copySelection' : 'terminal.panel.copyScreen');
});

watch(() => state.value.status, (next) => {
  if (next === 'connected') {
    switcherOpen.value = false;
  }
});

function refreshPage(): void {
  location.reload();
}

const collapseIcon = computed((): UiIconName => (dock.side.value === 'right' ? 'chevron-right' : 'chevron-down'));

function selectDockSide(side: TerminalDockSide): void {
  dock.side.value = side;
}

function toggleSwitcher(): void {
  switcherOpen.value = !switcherOpen.value;
}

function closeSwitcher(): void {
  switcherOpen.value = false;
}

function startSelectedCommand(command: string): void {
  switcherOpen.value = false;
  dock.startCommand(command);
}
</script>

<template>
  <section class="terminal-panel" :aria-label="t('terminal.panel.label')">
    <header>
      <button
        v-if="canSwitch && activeCommand"
        type="button"
        class="session-pill"
        :class="{ active: switcherOpen }"
        :aria-expanded="switcherOpen"
        :title="t('terminal.panel.switchTitle')"
        @click="toggleSwitcher"
      >
        <span class="dot" :class="status.tone" aria-hidden="true" />
        <UiIcon :name="sessionIcon" :size="14" />
        <span class="pill-label">{{ activeCommand.label }}</span>
        <UiIcon class="pill-chevron" :name="switcherChevron" :size="12" />
      </button>
      <div v-else class="idle-title">
        <UiIcon name="terminal" :size="15" />
        <h2>{{ t('terminal.panel.title') }}</h2>
      </div>
      <span class="status" :class="status.tone" role="status">
        <span v-if="!canSwitch" class="dot" :class="status.tone" aria-hidden="true" />
        <DetailToggle :text="statusText" :detail="lastError" />
      </span>
      <div class="actions">
        <IconButton v-if="canSwitch" class="tool" icon="restart" :size="15" :label="t('terminal.panel.restart')" :title="t('terminal.panel.restart')" @click="dock.session.restart" />
        <div class="dock-switch" role="group" :aria-label="t('terminal.panel.dockGroup')">
          <IconButton
            v-for="option in sides"
            :key="option.side"
            class="tool"
            :class="{ active: dock.side.value === option.side }"
            :icon="option.icon"
            :size="15"
            :label="option.label"
            :title="option.label"
            :aria-pressed="dock.side.value === option.side"
            @click="selectDockSide(option.side)"
          />
        </div>
        <IconButton class="tool" :icon="collapseIcon" :size="15" :label="t('terminal.panel.collapse')" :title="t('terminal.panel.collapse')" @click="dock.collapse" />
      </div>
    </header>
    <div v-if="showContextBar" class="context-bar">
      <span v-if="directoryShort" class="cwd-chip">
        <span class="cwd-prefix">{{ t('terminal.panel.cwdLabel') }}</span>
        <DetailToggle :text="directoryShort" :detail="directoryFull" />
      </span>
      <span v-if="showCommandEcho && activeCommand" class="cmd-echo">{{ activeCommand.command }}</span>
      <button
        type="button"
        class="copy-btn"
        :class="{ active: isCopyHighlighted }"
        :title="t('terminal.panel.copyHint')"
        @click="writeTerminalClipboard"
      >
        <UiIcon name="copy" :size="12" />
        <span>{{ copyLabel }}</span>
      </button>
      <span class="wired-tag">{{ t('terminal.panel.wired') }}</span>
    </div>
    <p v-if="reloadHint" class="notice" role="alert">
      <span>{{ t('terminal.notice.reload') }}</span>
      <button type="button" @click="refreshPage">{{ t('terminal.notice.reloadAction') }}</button>
    </p>
    <p v-else-if="failure !== null" class="notice" role="alert">
      <span>{{ t('terminal.notice.failed', { reason: failure }) }}</span>
      <button type="button" @click="dock.session.restart">{{ t('terminal.notice.restartAction') }}</button>
      <button type="button" @click="toggleSwitcher">{{ t('terminal.panel.switch') }}</button>
    </p>
    <TerminalLauncher
      v-if="showLauncher"
      :presets="presets"
      :current-command="launch?.command"
      :can-cancel="canSwitch"
      @start="startSelectedCommand"
      @cancel="closeSwitcher"
    />
    <div ref="host" class="screen" :class="{ hidden: showLauncher }" />
  </section>
</template>

<style scoped src="./terminal-panel.css"></style>
