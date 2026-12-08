<script setup lang="ts">
import { computed, watch } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import type { Selection } from '../composables/useCanvasNavigation';
import { findMemberSymbol } from '../lib/card-keys';
import { TRACE_DIRECTIONS, TRACE_HINTS, TRACE_LABELS } from '../lib/edge-trace';
import type { Region } from '../lib/regions';
import CanvasLegend from './CanvasLegend.vue';
import FlowCanvas from './FlowCanvas.vue';

const state = useReviewContext();
const isReview = computed(() => state.mode.value === 'review');
const isArchitecture = computed(() => state.mode.value === 'architecture');
const fitKey = computed(() => [state.mode.value, state.selectedKey.value, state.disabledPathKeys.value.size, state.canvas.value === undefined].join('|'));
const selectedId = computed(() => {
  const selection = state.selection.value;

  if (state.architectureFocus.value !== undefined) {
    return state.architectureFocus.value;
  }

  if (selection?.kind === 'table') {
    return `table:${selection.id}`;
  }

  return selection?.kind === 'class' && isArchitecture.value ? `class:${selection.id}` : selection?.id;
});
const clickableRegions: Region[] = ['database'];
const revealCardId = computed(() => state.cardFocus.value?.cardId ?? (state.lastOpenedTable.value && `structure:${state.lastOpenedTable.value}`));

watch([state.mode, state.selectedKey], () => {
  state.removeTraceStarts();
  state.cardFocus.value = undefined;
});

watch(state.lastOpenedTable, () => {
  state.cardFocus.value = undefined;
});

function toggleFocus(targetId: string): void {
  state.toggleTraceStart(targetId);
}

function describeCardDetails(cardId: string): Selection | 'schema' | undefined {
  const [prefix] = cardId.split(':');

  if (cardId === 'database') {
    return 'schema';
  }

  if (prefix === 'table' || prefix === 'structure') {
    return { kind: 'table', id: cardId.slice(cardId.indexOf(':') + 1) };
  }

  if (prefix === 'external' || prefix === 'class') {
    return { kind: prefix === 'external' ? 'external' : 'class', id: cardId.slice(cardId.indexOf(':') + 1) };
  }

  if (prefix === 'project' || prefix === 'module') {
    return undefined;
  }

  return { kind: state.report.graph.nodes.some((node) => node.id === cardId) ? 'symbol' : 'class', id: cardId };
}

function describeMemberDetails(rowId: string, cardId: string): Selection {
  const classKey = rowId.slice(0, rowId.indexOf('#'));
  const symbolId = findMemberSymbol(state.report.graph.nodes, classKey, rowId.slice(classKey.length + 1));

  return symbolId === undefined ? { kind: 'class', id: cardId.replace(/^class:/, '') } : { kind: 'symbol', id: symbolId };
}

function describeDetails(targetId: string, cardId: string): Selection | 'schema' | undefined {
  if (targetId === cardId) {
    return describeCardDetails(cardId);
  }

  if (/^(module|project):/.test(targetId)) {
    return undefined;
  }

  if (/^(class|table):/.test(targetId)) {
    return describeCardDetails(targetId);
  }

  if (targetId.startsWith('col:')) {
    return describeCardDetails(cardId);
  }

  return targetId.includes('#') ? describeMemberDetails(targetId, cardId) : { kind: 'symbol', id: targetId };
}

function openDetails(targetId: string, cardId: string): void {
  const details = describeDetails(targetId, cardId);

  if (details === 'schema') {
    state.openSchema();
  } else if (details !== undefined) {
    state.select(details);
  }
}

function selectRow(rowId: string): void {
  if (rowId.startsWith('module:')) {
    state.toggleModule(rowId);
  } else {
    toggleFocus(rowId);
  }
}
</script>

<template>
  <FlowCanvas
    flow-id="main"
    :canvas="state.canvas.value"
    :fit-key="fitKey"
    :zoom="state.layout.canvasZoom.value"
    @zoom="(zoom) => { state.layout.canvasZoom.value = zoom; }"
    :selected-id="selectedId"
    :clickable-regions="clickableRegions"
    @card="toggleFocus"
    @row="selectRow"
    @details="openDetails"
    @region="state.openSchema()"
    @toggle="(cardId) => (/^(module|rest):/.test(cardId) ? state.toggleModule(cardId) : state.toggleCard(cardId))"
    @structure="(cardId) => state.toggleTable(cardId.slice(cardId.indexOf(':') + 1))"
    @region-depth="state.applyRegionDepth"
    @card-depth="state.applyCardDepth"
    :reveal-card-id="revealCardId"
    :reveal-tick="state.cardFocus.value?.tick"
    @pane="state.select(undefined); state.removeTraceStarts()"
    :hovered-id="state.hoveredCardId.value"
    :details-for="(targetId, cardId) => describeDetails(targetId, cardId) !== undefined"
    :start-at-change="!isReview"
    :trace-starts="[...state.traceStarts.value]"
    :trace-direction="state.traceDirection.value"
    @hover="(cardId) => { state.hoveredCardId.value = cardId; }"
  >
    <p v-if="!state.canvas.value || state.canvas.value.cards.length === 0" class="empty">
      {{ isReview ? '從左邊選一個項目，或在右邊勾選至少一條路徑' : '這份報告沒有這部分的資料' }}
    </p>
    <div v-if="state.traceStarts.value.size > 0" class="trace-bar" role="group" aria-label="線的方向">
      <span class="trace-count">選了 {{ state.traceStarts.value.size }} 個</span>
      <button
        v-for="direction in TRACE_DIRECTIONS"
        :key="direction"
        :class="{ active: state.traceDirection.value === direction }"
        :aria-pressed="state.traceDirection.value === direction"
        :title="TRACE_HINTS[direction]"
        @click="state.traceDirection.value = direction"
      >
        {{ TRACE_LABELS[direction] }}
      </button>
      <button class="trace-clear" title="取消所有選取（Esc）" @click="state.removeTraceStarts()">清除</button>
    </div>
    <CanvasLegend />
  </FlowCanvas>
</template>

<style scoped>
.trace-bar {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md, 8px);
  background: var(--surface);
  box-shadow: 0 4px 16px rgb(0 0 0 / 30%);
  transform: translateX(-50%);
  font-size: 13px;
}

.trace-count {
  margin-right: 6px;
  color: var(--muted);
}

.trace-bar button {
  min-width: 52px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.trace-bar button:hover {
  background: var(--accent-soft);
}

.trace-bar button.active {
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

.trace-bar .trace-clear {
  margin-left: 4px;
  color: var(--muted);
}

.empty {
  position: absolute;
  inset: 40% 0 auto;
  color: var(--muted);
  text-align: center;
}
</style>
