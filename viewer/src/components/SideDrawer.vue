<script setup lang="ts">
import { computed } from 'vue';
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
const selection = computed(() => state.selection.value);
const tabs = computed(() => [
  ...(state.schemaOpen.value ? [{ tab: 'schema' as DrawerTab, label: '結構圖' }] : []),
  ...(selection.value ? [{ tab: 'details' as DrawerTab, label: '細節' }] : []),
]);
</script>

<template>
  <aside v-if="state.drawerCollapsed.value && !standalone" class="rail" aria-label="補充（已收合）">
    <button class="icon" title="展開" aria-label="展開補充抽屜" @click="state.drawerCollapsed.value = false"><UiIcon name="chevron-left" /></button>
    <button v-for="item in tabs" :key="item.tab" class="rail-tab" :class="{ active: state.drawerTab.value === item.tab }" @click="state.openDrawerTab(item.tab)">
      {{ item.label }}
    </button>
  </aside>
  <aside v-else class="side-drawer" aria-label="補充">
    <header>
      <button v-if="!standalone" class="icon" title="收合" aria-label="收合補充抽屜" @click="state.drawerCollapsed.value = true"><UiIcon name="chevron-right" /></button>
      <div class="tabs" role="tablist">
        <button v-for="item in tabs" :key="item.tab" role="tab" :aria-selected="state.drawerTab.value === item.tab" :class="{ active: state.drawerTab.value === item.tab }" @click="state.openDrawerTab(item.tab)">
          {{ item.label }}
        </button>
      </div>
      <button v-if="standalone" class="window-button" title="把補充抽屜放回主視窗" @click="emit('dock')">收回主視窗</button>
      <button v-else class="window-button" title="在另一個視窗打開，可以拖到第二個螢幕" @click="emit('popout')">另開視窗 ↗</button>
      <button v-if="tabs.length > 0" class="close" title="關閉這一頁（Esc）" aria-label="關閉這一頁" @click="state.closeDrawerTab()"><UiIcon name="close" /></button>
    </header>
    <p v-if="tabs.length === 0" class="waiting">在主視窗點方法、資料表或外部服務，這裡會顯示細節；按資料庫區標題的「看完整結構」會顯示結構圖。</p>
    <SchemaPane v-if="state.drawerTab.value === 'schema' && state.schemaOpen.value" />
    <div v-else-if="selection" class="content">
      <button v-if="state.schemaOpen.value" class="back" @click="state.openDrawerTab('schema')">← 回到結構圖</button>
      <SymbolDetails v-if="selection.kind === 'symbol'" :symbol-id="selection.id" />
      <TableDetails v-else-if="selection.kind === 'table'" :table="selection.id" />
      <ExternalDetails v-else-if="selection.kind === 'external'" :service="selection.id" />
      <ClassDetails v-else :class-key="selection.id" />
    </div>
  </aside>
</template>

<style scoped src="./side-drawer.css"></style>
