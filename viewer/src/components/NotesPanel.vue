<script setup lang="ts">
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { resolveCard } from '../view-data/card-keys';
import { findNode } from '../view-data/lookups';
import type { Note } from '../filter/note-cards';

const CLASS_KEY = /^(cs|ts):/;
const state = useReviewContext();
const { t, locale } = useI18n();
const newestFirst = computed(() => [...state.notes.value].reverse());
const canvasCardIds = computed(() => new Set(state.canvas.value?.cards.map((card) => card.id) ?? []));

function describeTarget(note: Note): string {
  const { target } = note;

  if ('route' in target) {
    return target.route;
  }

  if ('table' in target) {
    return t('details.notes.table', { table: target.table });
  }

  if ('card' in target) {
    return target.card.replace(/^(cs|ts):/, '');
  }

  return findNode(state.report, target.symbol)?.name ?? resolveCard(state.report, target.symbol).title;
}

function formatTime(note: Note): string {
  const time = new Date(note.created_at);

  return Number.isNaN(time.getTime()) ? note.created_at : time.toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' });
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

  if (state.mode.value === 'architecture' && CLASS_KEY.test(cardKey)) {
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

  if (cardKey === undefined) {
    return false;
  }

  return state.mode.value === 'architecture' ? CLASS_KEY.test(cardKey) || state.isLocatable(cardKey) : canvasCardIds.value.has(cardKey);
}

function findCardKey(note: Note): string | undefined {
  return [...state.notePlacement.value.byCard.entries()].find(([, placed]) => placed.some((candidate) => candidate.id === note.id))?.[0];
}

watch(() => state.notes.value.length, () => state.markNotesSeen(), { immediate: true });
</script>

<template>
  <section class="notes" :aria-label="t('details.notes.label')">
    <p v-if="!state.serveOnline.value" class="offline">{{ t('details.notes.offline') }}</p>
    <i18n-t v-if="newestFirst.length === 0" keypath="details.notes.empty" tag="p" class="empty" scope="global">
      <template #command><code>digua note add</code></template>
    </i18n-t>
    <ol v-else>
      <li v-for="note in newestFirst" :key="note.id">
        <button v-if="isReachable(note)" type="button" class="target" :title="t('details.notes.goTo', { target: describeTarget(note) })" @click="openNote(note)">{{ describeTarget(note) }}</button>
        <span v-else class="target unreachable" :title="t('details.notes.unreachableTitle')">{{ t('details.notes.unreachable', { target: describeTarget(note) }) }}</span>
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
  font-family: var(--font-code);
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
