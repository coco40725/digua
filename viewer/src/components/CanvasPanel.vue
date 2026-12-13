<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { locateTraceStart } from '../filter/edge-trace';
import { listPickEntries } from '../filter/pick-order';
import PickItem from './PickItem.vue';

const state = useReviewContext();
const { t } = useI18n();
const isArchitecture = computed(() => state.mode.value === 'architecture');
const cards = computed(() => (isArchitecture.value ? state.focusCanvas.value?.cards : state.canvas.value?.cards) ?? []);
const entries = computed(() => listPickEntries([...state.traceStarts.value.keys()], (targetId) => locateTraceStart(cards.value, targetId)?.cardId));
const openId = ref<string>();

watch(() => [...state.traceStarts.value.keys()], (keys, previous) => {
  const added = keys.find((key) => !(previous ?? []).includes(key));

  if (added !== undefined) {
    openId.value = added;
  }
}, { immediate: true });

function toggleOpen(targetId: string): void {
  openId.value = openId.value === targetId ? undefined : targetId;
}

function locateStart(targetId: string): void {
  const focusCardId = locateTraceStart(cards.value, targetId)?.cardId;

  openId.value = targetId;

  if (isArchitecture.value) {
    if (focusCardId !== undefined) {
      state.showReviewCard(focusCardId);
    }

    if (state.isSplitFocus.value && !targetId.startsWith('table:')) {
      state.locateCanvasCard(targetId);
    }

    return;
  }

  if (focusCardId !== undefined) {
    state.locateCanvasCard(focusCardId);
  }
}
</script>

<template>
  <div class="canvas-panel">
    <section aria-labelledby="picked-heading">
      <div class="heading">
        <h2 id="picked-heading">{{ t('details.picked.heading') }}</h2>
        <button v-if="state.traceStarts.value.size > 0" class="link" :title="t('details.picked.clearTitle')" @click="state.removeTraceStarts">{{ t('details.picked.clear') }}</button>
      </div>
      <p v-if="state.traceStarts.value.size === 0" class="empty">{{ t('details.picked.empty') }}</p>
      <ul v-else class="picks">
        <PickItem v-for="entry in entries" :key="entry.targetId" :entry="entry" :open="openId === entry.targetId" @toggle="toggleOpen(entry.targetId)" @locate="locateStart(entry.targetId)" />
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
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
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
  gap: 2px;
  padding: 0 var(--space-3) var(--space-3);
}

</style>
