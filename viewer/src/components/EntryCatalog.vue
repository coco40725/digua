<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { filterSections } from '../filter/catalog-groups';
import { groupCatalogSections } from '../view-data/entry-catalog';
import CatalogSection from './CatalogSection.vue';
import MechanismCatalog from './MechanismCatalog.vue';

const { t } = useI18n();
const state = useReviewContext();
const sections = groupCatalogSections(state.catalog);
const query = ref('');
const shownSections = computed(() => filterSections(sections, query.value));
const drawnCount = computed(() => state.architecturePathKeys.value.size);
const showMechanisms = computed(() => state.served.value && state.mechanismCatalog.length > 0);

function removeDrawnPaths(): void {
  state.architecturePathKeys.value = new Set();
}
</script>

<template>
  <div class="entry-catalog">
    <label v-if="sections.length > 0" class="catalog-search">
      <span class="sr-only">{{ t('shell.entryCatalog.searchLabel') }}</span>
      <input v-model="query" type="search" :placeholder="t('shell.entryCatalog.searchPlaceholder')" autocomplete="off" spellcheck="false">
    </label>
    <p class="tip">
      <span>{{ t('shell.entryCatalog.tip') }}</span>
      <button v-if="drawnCount > 0" @click="removeDrawnPaths">{{ t('shell.entryCatalog.clear', { count: drawnCount }, drawnCount) }}</button>
    </p>
    <p v-if="sections.length === 0" class="empty">{{ t('shell.entryCatalog.noEntries') }}</p>
    <p v-else-if="shownSections.length === 0" class="empty">{{ t('shell.entryCatalog.noMatch', { query }) }}</p>
    <CatalogSection v-for="section in shownSections" :key="section.label" :section="section" :searching="query.trim() !== ''" />
    <MechanismCatalog v-if="showMechanisms" />
  </div>
</template>

<style scoped>
.entry-catalog {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: var(--space-4);
}

.filter {
  display: flex;
  margin: var(--space-3) var(--space-4) 0;
  padding: 3px;
  border-radius: 8px;
  background: var(--subtle);
}

.filter button {
  flex: 1;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: var(--text-sm);
  line-height: 26px;
  white-space: nowrap;
  cursor: pointer;
}

.filter b {
  margin-left: 4px;
  color: var(--muted);
  font-weight: 500;
}

.filter .active {
  background: var(--surface);
  color: var(--ink);
  font-weight: 500;
  box-shadow: 0 1px 2px var(--shadow);
}

.filter .active b {
  color: var(--accent);
}

.catalog-search {
  position: sticky;
  top: 0;
  z-index: 1;
  display: block;
  padding: var(--space-3) var(--space-4) var(--space-2);
  background: var(--surface);
}

.catalog-search input {
  width: 100%;
  height: 32px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--ink);
}

.catalog-search input:focus {
  border-color: var(--accent);
  outline: none;
}

.tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  margin: var(--space-2) var(--space-4) 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.tip button {
  flex-shrink: 0;
  white-space: nowrap;
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-xs);
  cursor: pointer;
}

.tip button:hover {
  border-color: var(--accent);
  color: var(--ink);
}

h3 {
  display: flex;
  gap: var(--space-2);
  align-items: baseline;
  margin: var(--space-3) 0 var(--space-1);
  padding: 0 var(--space-4);
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
}

h3 span {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  padding: var(--space-3) var(--space-4);
  color: var(--muted);
}
</style>
