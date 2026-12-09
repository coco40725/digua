<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import TraceStartName from './TraceStartName.vue';
import { describeTraceStart, findTraceStartParts, locateTraceStart, TRACE_DIRECTIONS, TRACE_HINTS, TRACE_LABELS } from '../lib/edge-trace';
import IconButton from './IconButton.vue';
import PickNeighbors from './PickNeighbors.vue';

const state = useReviewContext();
const cards = computed(() => state.canvas.value?.cards ?? []);

function describeStart(targetId: string): string {
  return describeTraceStart(cards.value, targetId);
}

function findStartParts(targetId: string) {
  return findTraceStartParts(cards.value, targetId);
}

function locateStart(targetId: string): void {
  const point = locateTraceStart(cards.value, targetId);

  if (point !== undefined) {
    state.locateCanvasCard(point.cardId);
  }
}
</script>

<template>
  <div class="canvas-panel">
    <section aria-labelledby="picked-heading">
      <div class="heading">
        <h2 id="picked-heading">選取的卡片與方法</h2>
        <button v-if="state.traceStarts.value.size > 0" class="link" title="取消所有選取（Esc）" @click="state.removeTraceStarts()">全部清除</button>
      </div>
      <p v-if="state.traceStarts.value.size === 0" class="empty">點畫布上的卡片或方法，就會列在這裡，並畫出它的上下游；要把畫面上還沒有的卡長出來，按這裡的「長出」。</p>
      <ul v-else class="picks">
        <li v-for="[targetId, direction] in state.traceStarts.value" :key="targetId" class="pick">
          <div class="pick-head">
            <TraceStartName :parts="findStartParts(targetId)" :title="`移到 ${describeStart(targetId)}`" @click="locateStart(targetId)" />
            <IconButton class="pick-remove" icon="close" :label="`取消選取 ${describeStart(targetId)}`" title="取消這個選取" @click="state.removeTraceStart(targetId)" />
          </div>
          <div class="segmented" role="group" :aria-label="`${describeStart(targetId)} 的線`">
            <button
              v-for="option in TRACE_DIRECTIONS"
              :key="option"
              :class="[option, { active: direction === option }]"
              :aria-pressed="direction === option"
              :title="TRACE_HINTS[option]"
              @click="state.applyTraceDirection(targetId, option)"
            >
              {{ TRACE_LABELS[option] }}
            </button>
          </div>
          <PickNeighbors :target-id="targetId" />
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.canvas-panel {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4) var(--space-2);
}

h2 {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.link {
  border: 0;
  background: transparent;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.empty {
  margin: 0;
  padding: 0 var(--space-4) var(--space-3);
  color: var(--muted);
  font-size: var(--text-sm);
  line-height: 1.6;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.picks {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: 0 var(--space-3) var(--space-3);
}

.pick {
  padding: var(--space-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--card);
}

.pick-head {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}

.pick-remove {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.pick-remove:hover {
  background: var(--card-hover);
}

.segmented {
  display: flex;
  margin-top: 6px;
  padding: 2px;
  border-radius: 6px;
  background: var(--subtle);
}

.segmented button {
  flex: 1;
  height: 26px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
}

.segmented button.active {
  background: var(--surface);
  color: var(--accent);
  font-weight: 600;
  box-shadow: 0 1px 2px var(--shadow);
}

.segmented button.up.active {
  color: var(--upstream);
}

</style>
