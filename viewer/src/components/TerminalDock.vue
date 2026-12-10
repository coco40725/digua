<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTerminalDockContext } from '../composables/useTerminalDock';
import SplitDivider from './SplitDivider.vue';
import TerminalPanel from './TerminalPanel.vue';

const { t } = useI18n();
const dock = useTerminalDockContext();
const right = computed(() => dock.side.value === 'right');
const panelSize = computed(() => (right.value ? { width: `${dock.width.value}px` } : { height: `${dock.height.value}px` }));
</script>

<template>
  <div class="terminal-dock" :class="dock.side.value">
    <slot />
    <template v-if="dock.available.value">
      <SplitDivider v-if="dock.shown.value && right" key="width" v-model="dock.width.value" measure="trailing" :min="320" :max="1100" :label="t('terminal.panel.width')" />
      <SplitDivider v-else-if="dock.shown.value" key="height" v-model="dock.height.value" orientation="horizontal" measure="trailing" :min="160" :max="900" :label="t('terminal.panel.height')" />
      <TerminalPanel v-show="dock.shown.value" class="panel" :style="panelSize" />
    </template>
  </div>
</template>

<style scoped>
.terminal-dock {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.terminal-dock.bottom {
  flex-direction: column;
}

.right > .panel {
  max-width: calc(100% - 320px);
}

.bottom > .panel {
  max-height: calc(100% - 160px);
}
</style>
