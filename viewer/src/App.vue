<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import ActivityRail from './components/ActivityRail.vue';
import CanvasHeader from './components/CanvasHeader.vue';
import HelpDialog from './components/HelpDialog.vue';
import LeftPanel from './components/LeftPanel.vue';
import MainCanvas from './components/MainCanvas.vue';
import SideDrawer from './components/SideDrawer.vue';
import SplitDivider from './components/SplitDivider.vue';
import StatusBar from './components/StatusBar.vue';
import TerminalDock from './components/TerminalDock.vue';
import TopBar from './components/TopBar.vue';
import { useReviewState } from './composables/useReviewState';
import { useServeBridge } from './composables/useServeBridge';
import { useTerminalDock } from './composables/useTerminalDock';
import { useWindowSync, type WindowRole } from './composables/useWindowSync';
import type { ViewData } from './view-data/view-data';

const props = defineProps<{ report: ViewData; role: WindowRole; served?: boolean; startPage?: boolean; projectName?: string; baseBranch?: string; headBranch?: string }>();
const state = useReviewState(props.report);

useServeBridge(state, props.served === true && props.role === 'main');
const windows = useWindowSync(state, props.role);
useTerminalDock(props.served === true && props.role === 'main', state.layout);
const helpOpen = ref(false);
const { t } = useI18n();
const drawerStyle = computed(() => (state.drawerCollapsed.value ? {} : { width: `${state.layout.detailWidth.value}px` }));

function openHelp(): void {
  helpOpen.value = true;
}

function closeHelp(): void {
  helpOpen.value = false;
}
</script>

<template>
  <div v-if="role === 'drawer'" class="drawer-window">
    <SideDrawer standalone @dock="windows.closeDrawerWindow" />
  </div>
  <div v-else class="app">
    <TopBar :detached="windows.detached.value" :start-page="startPage === true" :project-name="projectName" :base-branch="baseBranch" :head-branch="headBranch" @help="openHelp" @dock="windows.closeDrawerWindow" />
    <div class="body">
      <ActivityRail />
      <LeftPanel :style="{ width: `${state.layout.listWidth.value}px` }" />
      <SplitDivider v-if="!state.layout.listCollapsed.value" v-model="state.layout.listWidth.value" measure="leading" :min="220" :max="640" :label="t('shell.app.listWidth')" />
      <TerminalDock>
        <main>
          <CanvasHeader v-if="state.railTab.value !== 'tests'" />
          <MainCanvas />
        </main>
      </TerminalDock>
      <template v-if="state.drawerOpen.value && !windows.detached.value">
        <SplitDivider v-if="!state.drawerCollapsed.value" v-model="state.layout.detailWidth.value" measure="trailing" :min="320" :max="1100" :label="t('shell.app.drawerWidth')" />
        <SideDrawer :style="drawerStyle" @popout="windows.openDrawerWindow" />
      </template>
    </div>
    <StatusBar />
    <HelpDialog v-if="helpOpen" @close="closeHelp" />
  </div>
</template>

<style scoped>
.drawer-window {
  display: flex;
  height: 100%;
}

.drawer-window > * {
  flex: 1;
}

.app {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: clip;
}

.body {
  display: flex;
  flex: 1;
  min-height: 0;
}

main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
</style>
