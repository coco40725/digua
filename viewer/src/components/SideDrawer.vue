<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DrawerTab } from '../composables/useCanvasNavigation';
import { useReviewContext } from '../composables/useReviewState';
import ClassDetails from './ClassDetails.vue';
import ExternalDetails from './ExternalDetails.vue';
import SchemaPane from './SchemaPane.vue';
import SymbolDetails from './SymbolDetails.vue';
import TableDetails from './TableDetails.vue';
import UiIcon from './UiIcon.vue';

defineProps<{ standalone?: boolean }>();
const emit = defineEmits<{ popout: []; dock: [] }>();
const state = useReviewContext();
const { t } = useI18n();
const selection = computed(() => state.selection.value);
const tabs = computed(() => [
  ...(state.schemaOpen.value ? [{ tab: 'schema' as DrawerTab, label: t('details.drawer.schemaTab') }] : []),
  ...(selection.value ? [{ tab: 'details' as DrawerTab, label: t('details.drawer.detailsTab') }] : []),
]);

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

function openSchemaTab(): void {
  state.openDrawerTab('schema');
}
</script>

<template>
  <aside v-if="state.drawerCollapsed.value && !standalone" class="rail" :aria-label="t('details.drawer.railLabel')">
    <button class="icon" :title="t('details.drawer.expand')" :aria-label="t('details.drawer.expandLabel')" @click="expandDrawer"><UiIcon name="chevron-left" /></button>
    <button v-for="item in tabs" :key="item.tab" class="rail-tab" :class="{ active: state.drawerTab.value === item.tab }" @click="state.openDrawerTab(item.tab)">
      {{ item.label }}
    </button>
  </aside>
  <aside v-else class="side-drawer" :aria-label="t('details.drawer.label')">
    <header>
      <button v-if="!standalone" class="icon" :title="t('details.drawer.collapse')" :aria-label="t('details.drawer.collapseLabel')" @click="collapseDrawer"><UiIcon name="chevron-right" /></button>
      <div class="tabs" role="tablist">
        <button v-for="item in tabs" :key="item.tab" role="tab" :aria-selected="state.drawerTab.value === item.tab" :class="{ active: state.drawerTab.value === item.tab }" @click="state.openDrawerTab(item.tab)">
          {{ item.label }}
        </button>
      </div>
      <button v-if="standalone" class="window-button" :title="t('details.drawer.dockTitle')" @click="emitDock">{{ t('details.drawer.dock') }}</button>
      <button v-else class="window-button" :title="t('details.drawer.popoutTitle')" @click="emitPopout">{{ t('details.drawer.popout') }}<UiIcon name="external" :size="12" /></button>
      <button v-if="tabs.length > 0" class="close" :title="t('details.drawer.closeTitle')" :aria-label="t('details.drawer.close')" @click="state.closeDrawerTab"><UiIcon name="close" /></button>
    </header>
    <p v-if="tabs.length === 0" class="waiting">{{ t('details.drawer.waiting') }}</p>
    <SchemaPane v-if="state.drawerTab.value === 'schema' && state.schemaOpen.value" />
    <div v-else-if="selection" class="content">
      <button v-if="state.schemaOpen.value" class="back" @click="openSchemaTab"><UiIcon name="arrow-left" :size="12" />{{ t('details.drawer.backToSchema') }}</button>
      <SymbolDetails v-if="selection.kind === 'symbol'" :symbol-id="selection.id" />
      <TableDetails v-else-if="selection.kind === 'table'" :table="selection.id" />
      <ExternalDetails v-else-if="selection.kind === 'external'" :service="selection.id" />
      <ClassDetails v-else :class-key="selection.id" />
    </div>
  </aside>
</template>

<style scoped src="./side-drawer.css"></style>
