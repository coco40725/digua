<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { describeSchema } from '../lib/canvas-captions';
import FlowCanvas from './FlowCanvas.vue';

const state = useReviewContext();
const selectedId = computed(() => (state.selection.value?.kind === 'table' ? `table:${state.selection.value.id}` : undefined));
const fitKey = computed(() => state.schemaFocus.value ?? 'all');

function selectTable(cardId: string): void {
  state.select({ kind: 'table', id: cardId.slice(cardId.indexOf(':') + 1) });
}
</script>

<template>
  <section class="schema-pane" aria-label="資料庫結構">
    <div class="toolbar">
      <span v-if="state.schemaFocus.value" class="focus">
        只看 <span class="focus-name">{{ state.schemaFocus.value }}</span> 的關聯
        <button @click="state.openSchema()">看全部</button>
      </span>
      <span v-else class="summary">{{ describeSchema(state.report) }}</span>
      <span class="key"><i class="write" />寫入 <i class="read" />讀取</span>
    </div>
    <FlowCanvas
      flow-id="schema"
      :canvas="state.schemaCanvas.value"
      :fit-key="fitKey"
    :zoom="state.layout.canvasZoom.value"
    @zoom="(zoom) => { state.layout.canvasZoom.value = zoom; }"
      :selected-id="selectedId"
      :hovered-id="state.hoveredCardId.value"
      @card="selectTable"
      @row="(_, cardId) => selectTable(cardId)"
      @hover="(cardId) => { state.hoveredCardId.value = cardId; }"
    >
      <p v-if="(state.schemaCanvas.value?.cards.length ?? 0) === 0" class="empty">這份報告沒有資料表結構：repo 裡找不到 migration、EF Core model，CI 也沒給 schema dump。</p>
    </FlowCanvas>
  </section>
</template>

<style scoped>
.schema-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.toolbar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-3);
  min-height: 36px;
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: var(--text-sm);
}

.focus button {
  margin-left: var(--space-1);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
}

.key {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-left: auto;
  white-space: nowrap;
}

.key i {
  width: 10px;
  height: 3px;
  margin-left: var(--space-2);
  border-radius: 2px;
}

.key .write {
  background: var(--write);
}

.key .read {
  background: var(--text);
}

.empty {
  position: absolute;
  inset: 40% var(--space-5) auto;
  color: var(--muted);
  text-align: center;
}
</style>
