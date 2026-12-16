<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { describeSeed, filterMechanismCatalog, SYMBOL_SEED_PREFIX } from '../view-data/mechanism-catalog';
import MechanismSeedRow from './MechanismSeedRow.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const { t } = useI18n();
const state = useReviewContext();
const open = ref(true);
const query = ref('');
const groups = computed(() => filterMechanismCatalog(state.mechanismCatalog, query.value));
const symbolText = computed(() => query.value.trim().replace(/\s+/g, ''));
const symbolSeeds = computed(() => state.mechanismSeeds.value.filter((seed) => seed.startsWith(SYMBOL_SEED_PREFIX)));
const checkedCount = computed(() => state.mechanismSeeds.value.length);
const sectionIcon = computed((): UiIconName => (open.value ? 'chevron-down' : 'chevron-right'));
const channelCount = computed(() => state.mechanismCatalog.reduce((total, group) => total + group.channels.length, 0));

function isChecked(seed: string): boolean {
  return state.mechanismSeeds.value.includes(seed);
}

function toggleSeed(seed: string): void {
  state.toggleMechanismSeed(seed);
}

function toggleSection(): void {
  open.value = !open.value;
}

function addSymbolSeed(): void {
  const seed = `${SYMBOL_SEED_PREFIX}${symbolText.value}`;

  if (symbolText.value !== '' && !isChecked(seed)) {
    state.toggleMechanismSeed(seed);
  }

  query.value = '';
}
</script>

<template>
  <section class="mechanism-catalog" :aria-label="t('shell.mechanismCatalog.section')">
    <button type="button" class="section-head" :aria-expanded="open" @click="toggleSection">
      <UiIcon :name="sectionIcon" :size="12" />
      <span class="section-name">{{ t('shell.mechanismCatalog.section') }}</span>
      <span class="count">{{ channelCount }}</span>
    </button>
    <template v-if="open">
      <p class="tip">
        <span>{{ t('shell.mechanismCatalog.tip') }}</span>
        <button v-if="checkedCount > 0" type="button" @click="state.removeMechanismSeeds">{{ t('shell.mechanismCatalog.clear', { count: checkedCount }, checkedCount) }}</button>
      </p>
      <label class="search">
        <span class="sr-only">{{ t('shell.mechanismCatalog.searchLabel') }}</span>
        <input v-model="query" type="search" :placeholder="t('shell.mechanismCatalog.searchPlaceholder')" autocomplete="off" spellcheck="false" @keydown.enter="addSymbolSeed">
      </label>
      <button v-if="symbolText" type="button" class="add-symbol" @click="addSymbolSeed">{{ t('shell.mechanismCatalog.addSymbol', { text: symbolText }) }}</button>
      <div v-if="symbolSeeds.length > 0" class="group">
        <h4>{{ t('shell.mechanismCatalog.symbolSeeds') }}</h4>
        <ul>
          <MechanismSeedRow v-for="seed in symbolSeeds" :key="seed" :label="describeSeed(seed)" checked @toggle="toggleSeed(seed)" />
        </ul>
      </div>
      <p v-if="groups.length === 0" class="empty">{{ t('shell.mechanismCatalog.noMatch', { query }) }}</p>
      <div v-for="group in groups" :key="group.kind" class="group">
        <h4>{{ group.label }}<span>{{ group.channels.length }}</span></h4>
        <ul>
          <MechanismSeedRow
            v-for="row in group.channels"
            :key="row.seed"
            :label="row.channel"
            :summary="t('shell.mechanismCatalog.touchCount', { count: row.count }, row.count)"
            :checked="isChecked(row.seed)"
            @toggle="toggleSeed(row.seed)"
          />
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  margin-top: var(--space-3);
  padding: var(--space-1) var(--space-4) var(--space-1) 12px;
  border: 0;
  background: none;
  color: var(--text);
  font-size: var(--text-sm);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.section-head:hover {
  color: var(--ink);
}

.count {
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin: var(--space-1) var(--space-4) 0 28px;
  color: var(--muted);
  font-size: var(--text-xs);
}

.tip button,
.add-symbol {
  flex-shrink: 0;
  height: 24px;
  padding: 0 var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: var(--text-xs);
  cursor: pointer;
}

.tip button:hover,
.add-symbol:hover {
  border-color: var(--accent);
  color: var(--ink);
}

.add-symbol {
  margin: var(--space-1) var(--space-4) 0 28px;
  max-width: calc(100% - 28px - var(--space-4));
  overflow-wrap: anywhere;
  height: auto;
  min-height: 24px;
  text-align: left;
}

.search {
  display: block;
  margin: var(--space-2) var(--space-4) 0 28px;
}

.search input {
  width: 100%;
  height: 28px;
  padding: 0 var(--space-2);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--ink);
}

.search input:focus {
  border-color: var(--accent);
  outline: none;
}

.group h4 {
  display: flex;
  gap: var(--space-2);
  margin: var(--space-3) var(--space-4) var(--space-1) 28px;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 500;
}

.group h4 span {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

ul {
  margin: 0;
  padding: 0 0 0 20px;
  list-style: none;
}

.empty {
  margin: var(--space-2) var(--space-4) 0 28px;
  color: var(--muted);
  font-size: var(--text-xs);
}
</style>
