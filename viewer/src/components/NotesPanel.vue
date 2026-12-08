<script setup lang="ts">
import { computed, watch } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { resolveCard } from '../lib/card-keys';
import type { Note } from '../lib/note-cards';

const state = useReviewContext();
const newestFirst = computed(() => [...state.notes.value].reverse());
const nodesById = computed(() => new Map(state.report.graph.nodes.map((node) => [node.id, node])));
const canvasCardIds = computed(() => new Set(state.canvas.value?.cards.map((card) => card.id) ?? []));

function describeTarget(note: Note): string {
  const { target } = note;

  if ('route' in target) {
    return target.route;
  }

  if ('table' in target) {
    return `資料表 ${target.table}`;
  }

  if ('card' in target) {
    return target.card.replace(/^(cs|ts):/, '');
  }

  return nodesById.value.get(target.symbol)?.name ?? resolveCard(target.symbol, undefined).title;
}

function formatTime(note: Note): string {
  const time = new Date(note.created_at);

  return Number.isNaN(time.getTime()) ? note.created_at : time.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
}

function openRoute(route: string): void {
  const unit = [...state.units.page, ...state.units.api].find((candidate) => candidate.title === route);

  if (unit !== undefined) {
    state.mode.value = 'review';
    state.unitKind.value = unit.kind;
    state.selectUnit(unit.key);
  }
}

function openNote(note: Note): void {
  const { target } = note;

  if ('route' in target) {
    openRoute(target.route);
    return;
  }

  const cardKey = findCardKey(note);

  if (cardKey === undefined) {
    return;
  }

  if (state.mode.value === 'architecture' && cardKey.startsWith('cs:')) {
    state.focusCanvasCard(`class:${cardKey}`);
  } else {
    state.locateCanvasCard(cardKey);
  }
}

function isReachable(note: Note): boolean {
  const { target } = note;

  if ('route' in target) {
    return [...state.units.page, ...state.units.api].some((unit) => unit.title === target.route);
  }

  const cardKey = findCardKey(note);

  return cardKey !== undefined && (state.mode.value === 'architecture' || canvasCardIds.value.has(cardKey));
}

function findCardKey(note: Note): string | undefined {
  return [...state.notePlacement.value.byCard.entries()].find(([, placed]) => placed.some((candidate) => candidate.id === note.id))?.[0];
}

watch(() => state.notes.value.length, () => state.markNotesSeen(), { immediate: true });
</script>

<template>
  <section class="notes" aria-label="agent 的筆記">
    <p v-if="!state.serveOnline.value" class="offline">連不上 digua serve，筆記暫停更新。</p>
    <p v-if="newestFirst.length === 0" class="empty">還沒有筆記。agent 用 <code>digua note add</code> 寫的結論會出現在這裡。</p>
    <ol v-else>
      <li v-for="note in newestFirst" :key="note.id">
        <button v-if="isReachable(note)" type="button" class="target" :title="`移到 ${describeTarget(note)}`" @click="openNote(note)">{{ describeTarget(note) }}</button>
        <span v-else class="target unreachable" title="這張卡不在目前的畫布上，換一個頁面或 API，或展開更深的層級再找">{{ describeTarget(note) }}（不在目前的畫布上）</span>
        <p class="text">{{ note.text }}</p>
        <span class="meta">{{ note.author }} · {{ formatTime(note) }} · {{ note.id }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.notes {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-3) var(--space-4);
}

ol {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--card);
}

.target {
  align-self: flex-start;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font-family: var(--font-mono, monospace);
  font-size: var(--text-xs);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.unreachable {
  color: var(--muted);
  cursor: default;
}

button.target:hover {
  text-decoration: underline;
}

.text {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.meta {
  color: var(--faint);
  font-size: var(--text-xs);
}

.empty,
.offline {
  margin: 0 0 var(--space-3);
  color: var(--muted);
  font-size: var(--text-sm);
  line-height: 1.55;
}

.offline {
  color: var(--change);
}
</style>
