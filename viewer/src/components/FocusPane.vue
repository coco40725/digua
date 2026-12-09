<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import CanvasLegend from './CanvasLegend.vue';
import FlowCanvas from './FlowCanvas.vue';
import UiIcon from './UiIcon.vue';

defineProps<{ title: string; selectedId?: string; detailsFor: (targetId: string, cardId: string) => boolean }>();
const emit = defineEmits<{ card: [cardId: string]; row: [rowId: string, cardId: string]; details: [targetId: string, cardId: string] }>();
const state = useReviewContext();
const fitKey = computed(() => (state.isRouteView.value ? `routes:${state.architecturePathKeys.value.size}` : ([...state.traceStarts.value.keys()][0] ?? '')));
</script>

<template>
  <section class="focus-pane" aria-label="局部圖">
    <header class="focus-head">
      <div class="focus-title">
        <h2 v-if="state.isRouteView.value">路線：{{ state.architecturePathKeys.value.size }} 條</h2>
        <h2 v-else>局部圖：{{ title }}</h2>
        <p v-if="state.isRouteView.value">勾選的路線依序排成頁面、API／排程、後端、資料表與外部服務四欄；點「經過 N 個方法」看中間走過哪些方法</p>
        <p v-else>只畫你選的卡片或方法，加上它直接的上下游類別；點卡片再往外多畫一層</p>
      </div>
      <span v-if="state.focusPending.value" class="focus-pending">排版中…</span>
      <button v-if="state.isRouteView.value" type="button" class="focus-close" aria-label="清掉勾選的路線" title="清掉勾選的路線" @click="state.architecturePathKeys.value = new Set()"><UiIcon name="close" /></button>
      <button v-else type="button" class="focus-close" aria-label="關閉局部圖（Esc）" title="關閉局部圖，取消所有選取（Esc）" @click="state.removeTraceStarts()"><UiIcon name="close" /></button>
    </header>
    <FlowCanvas
      flow-id="focus"
      :canvas="state.focusCanvas.value"
      :fit-key="fitKey"
      :zoom="undefined"
      :selected-id="selectedId"
      :details-for="detailsFor"
      :trace-starts="[...state.traceStarts.value]"
      @card="(cardId) => emit('card', cardId)"
      @row="(rowId, cardId) => emit('row', rowId, cardId)"
      @details="(targetId, cardId) => emit('details', targetId, cardId)"
      @toggle="(cardId) => state.toggleCard(cardId)"
    >
      <CanvasLegend />
    </FlowCanvas>
  </section>
</template>

<style scoped>
.focus-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  border-left: 1px solid var(--border-strong);
  background: var(--bg);
}

.focus-head {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3) var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.focus-title {
  flex: 1;
  min-width: 0;
}

.focus-title h2 {
  margin: 0;
  color: var(--ink-strong);
  font-size: var(--text-md, 15px);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.focus-title p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.focus-pending {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 28px;
}

.focus-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font-size: 16px;
  cursor: pointer;
}

.focus-close:hover {
  background: var(--card-hover);
}

</style>
