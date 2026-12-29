<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import ClassDetails from './ClassDetails.vue';
import DependencyEdgeDetails from './DependencyEdgeDetails.vue';
import ExternalDetails from './ExternalDetails.vue';
import SymbolDetails from './SymbolDetails.vue';
import TableDetails from './TableDetails.vue';
import TestDetails from './TestDetails.vue';
import UiIcon from './UiIcon.vue';

defineProps<{ standalone?: boolean }>();
const emit = defineEmits<{ popout: []; dock: [] }>();
const state = useReviewContext();
const { t } = useI18n();
const selection = computed(() => state.selection.value);

function expandDrawer(): void {
  state.drawerCollapsed.value = false;
}

function collapseDrawer(): void {
  state.drawerCollapsed.value = true;
}

function emitDock(): void {
  emit('dock');
}

function emitPopout(): void {
  emit('popout');
}
</script>

<template>
  <aside v-if="state.drawerCollapsed.value && !standalone" class="rail" :aria-label="t('details.drawer.railLabel')">
    <button class="icon" :title="t('details.drawer.expand')" :aria-label="t('details.drawer.expandLabel')" @click="expandDrawer"><UiIcon name="chevron-left" /></button>
    <button v-if="selection" class="rail-tab active" @click="expandDrawer">
      {{ t('details.drawer.detailsTab') }}
    </button>
  </aside>
  <aside v-else class="side-drawer" :aria-label="t('details.drawer.label')">
    <header>
      <button v-if="!standalone" class="icon" :title="t('details.drawer.collapse')" :aria-label="t('details.drawer.collapseLabel')" @click="collapseDrawer"><UiIcon name="chevron-right" /></button>
      <span class="drawer-title">{{ t('details.drawer.detailsTab') }}</span>
      <button v-if="standalone" class="window-button" :title="t('details.drawer.dockTitle')" @click="emitDock">{{ t('details.drawer.dock') }}</button>
      <button v-else class="window-button" :title="t('details.drawer.popoutTitle')" @click="emitPopout">{{ t('details.drawer.popout') }}<UiIcon name="external" :size="12" /></button>
      <button v-if="selection" class="close" :title="t('details.drawer.closeTitle')" :aria-label="t('details.drawer.close')" @click="state.closeDrawerTab"><UiIcon name="close" /></button>
    </header>
    <p v-if="!selection" class="waiting">{{ t('details.drawer.waiting') }}</p>
    <div v-else class="content">
      <SymbolDetails v-if="selection.kind === 'symbol'" :symbol-id="selection.id" />
      <TableDetails v-else-if="selection.kind === 'table'" :table="selection.id" />
      <ExternalDetails v-else-if="selection.kind === 'external'" :service="selection.id" />
      <DependencyEdgeDetails v-else-if="selection.kind === 'dependency'" :selection-id="selection.id" />
      <TestDetails v-else-if="selection.kind === 'test'" :test-id="selection.id" />
      <ClassDetails v-else :class-key="selection.id" />
    </div>
  </aside>
</template>

<style scoped src="./side-drawer.css"></style>
