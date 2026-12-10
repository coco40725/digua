<script setup lang="ts">
import '@xterm/xterm/css/xterm.css';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { TerminalDockSide } from '../composables/useLayoutPrefs';
import { useTerminalDockContext } from '../composables/useTerminalDock';
import { useTerminalScreen } from '../composables/useTerminalScreen';
import { describeTerminalStatus, needsReloadHint, readExitFailure } from '../terminal/terminal-status';
import DetailToggle from './DetailToggle.vue';
import IconButton from './IconButton.vue';
import type { UiIconName } from './UiIcon.vue';

const { t } = useI18n();
const dock = useTerminalDockContext();
const host = ref<HTMLElement>();
const state = dock.session.state;
const status = computed(() => describeTerminalStatus(state.value));
const launch = computed(() => (state.value.status === 'connected' || state.value.status === 'exited' ? state.value : undefined));
const reloadHint = computed(() => needsReloadHint(state.value));
const failure = computed(() => readExitFailure(state.value));
const statusText = computed(() => t(`terminal.status.${status.value.phrase}`, status.value.values));
const lastError = computed(() => dock.session.lastError.value ?? undefined);
const sides: { side: TerminalDockSide; icon: UiIconName; label: string }[] = [
  { side: 'right', icon: 'dock-right', label: t('terminal.panel.dockRight') },
  { side: 'bottom', icon: 'dock-bottom', label: t('terminal.panel.dockBottom') },
];

useTerminalScreen(host, dock);

function refreshPage(): void {
  location.reload();
}

const commandTitle = computed(() => {
  const directory = launch.value?.directory;

  return directory ? t('terminal.panel.directory', { directory }) : undefined;
});
const collapseIcon = computed((): UiIconName => (dock.side.value === 'right' ? 'chevron-right' : 'chevron-down'));

function selectDockSide(side: TerminalDockSide): void {
  dock.side.value = side;
}
</script>

<template>
  <section class="terminal-panel" :aria-label="t('terminal.panel.label')">
    <header>
      <h2>{{ t('terminal.panel.title') }}</h2>
      <span v-if="launch" class="command code">{{ launch.command }}</span>
      <span v-if="commandTitle" class="directory code">{{ commandTitle }}</span>
      <span class="status" :class="status.tone" role="status">
        <span class="dot" aria-hidden="true" /><DetailToggle :text="statusText" :detail="lastError" />
      </span>
      <div class="actions">
        <IconButton v-if="state.status === 'exited'" class="tool" icon="restart" :size="16" :label="t('terminal.panel.restart')" :title="t('terminal.panel.restart')" @click="dock.session.restart" />
        <div class="dock-switch" role="group" :aria-label="t('terminal.panel.dockGroup')">
          <IconButton
            v-for="option in sides"
            :key="option.side"
            class="tool"
            :class="{ active: dock.side.value === option.side }"
            :icon="option.icon"
            :size="16"
            :label="option.label"
            :title="option.label"
            :aria-pressed="dock.side.value === option.side"
            @click="selectDockSide(option.side)"
          />
        </div>
        <IconButton class="tool" :icon="collapseIcon" :size="16" :label="t('terminal.panel.collapse')" :title="t('terminal.panel.collapse')" @click="dock.collapse" />
      </div>
    </header>
    <p v-if="reloadHint" class="notice" role="alert">
      <span>{{ t('terminal.notice.reload') }}</span>
      <button type="button" @click="refreshPage">{{ t('terminal.notice.reloadAction') }}</button>
    </p>
    <p v-else-if="failure !== null" class="notice" role="alert">
      <span>{{ t('terminal.notice.failed', { reason: failure }) }}</span>
      <button type="button" @click="dock.session.restart">{{ t('terminal.notice.restartAction') }}</button>
    </p>
    <div ref="host" class="screen" />
  </section>
</template>

<style scoped>
.terminal-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}

header {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px var(--space-2);
  min-height: 40px;
  box-sizing: border-box;
  padding: 4px var(--space-2) 4px var(--space-3);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}

.command,
.directory {
  min-width: 0;
  color: var(--faint);
  font-family: var(--font-code);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.status {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
  white-space: nowrap;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--removed);
}

.status.live .dot {
  background: var(--added);
}

.status.waiting {
  color: var(--change);
}

.status.waiting .dot {
  background: var(--change);
}

.actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
}

.dock-switch {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--radius-md);
  background: var(--subtle);
}

.tool {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.dock-switch .tool {
  width: 26px;
  height: 24px;
  border-radius: var(--radius-sm);
}

.tool:hover {
  background: var(--subtle);
  color: var(--ink);
}

.dock-switch .tool:hover {
  background: var(--card-hover);
}

.tool.active {
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
  background: var(--accent-soft);
  color: var(--accent);
}

.tool:focus-visible,
.notice button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.notice {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border);
  background: var(--subtle);
  color: var(--ink);
  font-size: var(--text-xs);
  line-height: 1.5;
}

.notice button {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.notice button:hover {
  border-color: var(--accent);
}

.screen {
  flex: 1;
  min-width: 0;
  min-height: 0;
  padding: var(--space-2) 0 0 var(--space-2);
  overflow: hidden;
}

.screen :deep(.xterm) {
  --vscode-scrollbar-shadow: var(--shadow);

  height: 100%;
}

.screen :deep(.xterm .composition-view) {
  background: var(--surface);
  color: var(--ink-strong);
  text-decoration: underline var(--accent);
  text-underline-offset: 3px;
}
</style>
