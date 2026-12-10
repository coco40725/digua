<script setup lang="ts">
import { computed, ref } from 'vue';
import { groupSectionEntries } from '../filter/catalog-groups';
import type { CatalogSection } from '../view-data/entry-catalog';
import EntryItem from './EntryItem.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ section: CatalogSection; searching: boolean }>();
const sectionOpen = ref(true);
const openGroups = ref(new Set<string>());
const groups = computed(() => groupSectionEntries(props.section));
const isGrouped = computed(() => groups.value.length > 1 || groups.value[0]?.label !== '');
const isGroupOpen = (key: string) => props.searching || !isGrouped.value || openGroups.value.has(key);

function toggleGroup(key: string): void {
  const next = new Set(openGroups.value);

  if (!next.delete(key)) {
    next.add(key);
  }

  openGroups.value = next;
}

const sectionIcon = computed((): UiIconName => (sectionOpen.value ? 'chevron-down' : 'chevron-right'));
const describeGroupIcon = (key: string): UiIconName => (isGroupOpen(key) ? 'chevron-down' : 'chevron-right');

function toggleSection(): void {
  sectionOpen.value = !sectionOpen.value;
}
</script>

<template>
  <section class="catalog-section">
    <button type="button" class="section-head" :aria-expanded="sectionOpen" @click="toggleSection">
      <UiIcon :name="sectionIcon" :size="12" />
      <span class="section-name">{{ section.label }}</span>
      <span class="count">{{ section.entries.length }}</span>
    </button>
    <template v-if="sectionOpen">
      <div v-for="group in groups" :key="group.key" class="group">
        <button v-if="isGrouped" type="button" class="group-head" :aria-expanded="isGroupOpen(group.key)" @click="toggleGroup(group.key)">
          <UiIcon :name="describeGroupIcon(group.key)" :size="12" />
          <span class="group-name code">{{ group.label }}</span>
          <span class="count">{{ group.entries.length }}</span>
        </button>
        <ul v-if="isGroupOpen(group.key)" class="entries" :class="{ nested: isGrouped }">
          <EntryItem v-for="entry in group.entries" :key="entry.key" :entry="entry" />
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.section-head,
.group-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  border: 0;
  background: none;
  text-align: left;
  cursor: pointer;
}

.section-head {
  margin-top: var(--space-3);
  padding: var(--space-1) var(--space-4) var(--space-1) 12px;
  color: var(--text);
  font-size: var(--text-sm);
  font-weight: 600;
}

.section-head:hover,
.group-head:hover {
  color: var(--ink);
}

.group-head {
  padding: 6px var(--space-4) 6px 28px;
  color: var(--text);
  font-size: var(--text-sm);
}

.group-head:hover {
  background: var(--card-hover);
}

.group-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.count {
  margin-left: auto;
  color: var(--muted);
  font-size: var(--text-xs);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.section-name + .count {
  margin-left: 0;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

ul.entries {
  padding-left: 16px;
}

ul.entries.nested {
  padding-left: 32px;
}
</style>
