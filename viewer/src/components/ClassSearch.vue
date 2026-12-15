<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed, ref } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { findClasses, type ClassHit } from '../filter/class-search';

const state = useReviewContext();
const { t } = useI18n();
const query = ref('');
const activeIndex = ref(0);
const open = ref(false);
const hits = computed(() => findClasses(state.report, query.value));
const showList = computed(() => open.value && query.value.trim() !== '');

function openHit(hit: ClassHit | undefined): void {
  if (hit === undefined) {
    return;
  }

  if (!state.locateCanvasCard(hit.id) && !state.traceStarts.value.has(hit.id)) {
    state.toggleTraceStart(hit.id);
  }

  query.value = '';
  open.value = false;
}

function applyActiveStep(step: number): void {
  const count = hits.value.length;

  activeIndex.value = count === 0 ? 0 : (activeIndex.value + step + count) % count;
}

function applyQuery(event: Event): void {
  query.value = (event.target as HTMLInputElement).value;
  activeIndex.value = 0;
  open.value = true;
}

const activeDescendant = computed(() => (showList.value && hits.value[activeIndex.value] ? `class-hit-${activeIndex.value}` : undefined));

function openList(): void {
  open.value = true;
}

function closeList(): void {
  open.value = false;
}

function selectNextHit(): void {
  applyActiveStep(1);
}

function selectPreviousHit(): void {
  applyActiveStep(-1);
}

function selectHit(index: number): void {
  activeIndex.value = index;
}

function openActiveHit(): void {
  openHit(hits.value[activeIndex.value]);
}
</script>

<template>
  <div class="class-search">
    <input
      type="search"
      role="combobox"
      :aria-label="t('canvas.search.label')"
      aria-controls="class-search-list"
      :aria-expanded="showList"
      :aria-activedescendant="activeDescendant"
      :placeholder="t('canvas.search.placeholder')"
      :value="query"
      @input="applyQuery"
      @focus="openList"
      @blur="closeList"
      @keydown.down.prevent="selectNextHit"
      @keydown.up.prevent="selectPreviousHit"
      @keydown.enter.prevent="openActiveHit"
      @keydown.esc.prevent="closeList"
    >
    <ul v-if="showList" id="class-search-list" role="listbox" class="hits">
      <li v-if="hits.length === 0" class="none">{{ t('canvas.search.none', { query: query.trim() }) }}</li>
      <li
        v-for="(hit, index) in hits"
        :id="`class-hit-${index}`"
        :key="hit.id"
        role="option"
        :aria-selected="index === activeIndex"
        :class="{ active: index === activeIndex }"
        @mousedown.prevent
        @click="openHit(hit)"
        @mouseenter="selectHit(index)"
      >
        <span class="hit-name">{{ hit.name }}</span>
        <span v-if="hit.member" class="hit-member code">{{ t('canvas.search.member', { member: hit.member }) }}</span>
        <span class="hit-where">{{ hit.project }} · {{ hit.path }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.class-search {
  position: relative;
  flex: 0 1 260px;
  min-width: 140px;
}

input {
  width: 100%;
  height: 32px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--ink);
  font-size: var(--text-sm);
}

input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.hits {
  position: absolute;
  z-index: 20;
  top: calc(100% + 4px);
  right: 0;
  width: 420px;
  max-height: 360px;
  margin: 0;
  padding: var(--space-1);
  overflow-y: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
  list-style: none;
  white-space: normal;
}

.hits li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.hits li.active {
  background: var(--accent-soft);
}

.hit-name {
  color: var(--ink-strong);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.hit-member {
  color: var(--ink);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.hit-where {
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.none {
  color: var(--muted);
  font-size: var(--text-sm);
  cursor: default;
}
</style>
