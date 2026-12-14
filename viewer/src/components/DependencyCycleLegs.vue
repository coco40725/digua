<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DependencyCycleEdgeDetail } from '../view-data/dependency-edge-details';
import DependencySiteList from './DependencySiteList.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{
  edges: readonly DependencyCycleEdgeDetail[];
  resetKey: string;
  openAllFirst?: boolean;
}>();
const { t } = useI18n();
const openLegs = ref<Set<string>>(new Set());
const formatLegKey = (edge: { fromId: string; toId: string }) => `${edge.fromId}->${edge.toId}`;

watch([() => props.resetKey, () => props.edges], () => {
  openLegs.value = props.openAllFirst === true ? new Set(props.edges.map(formatLegKey)) : new Set();
}, { immediate: true });

function isLegOpen(key: string): boolean {
  return openLegs.value.has(key);
}

function toggleLeg(key: string): void {
  const next = new Set(openLegs.value);

  if (!next.delete(key)) next.add(key);
  openLegs.value = next;
}

function expandAllLegs(): void {
  openLegs.value = new Set(props.edges.map(formatLegKey));
}

function collapseAllLegs(): void {
  openLegs.value = new Set();
}

function describeLegIcon(key: string): UiIconName {
  return isLegOpen(key) ? 'chevron-down' : 'chevron-right';
}
</script>

<template>
  <div v-if="edges.length > 1" class="bulk-row">
    <button type="button" class="bulk-btn" @click="expandAllLegs">{{ t('details.dependency.expandAll') }}</button>
    <button type="button" class="bulk-btn" @click="collapseAllLegs">{{ t('details.dependency.collapseAll') }}</button>
  </div>
  <div v-for="edge in edges" :key="formatLegKey(edge)" class="cycle-leg">
    <button type="button" class="cycle-leg-toggle" :aria-expanded="isLegOpen(formatLegKey(edge))" @click="toggleLeg(formatLegKey(edge))">
      <UiIcon :name="describeLegIcon(formatLegKey(edge))" :size="12" />
      <span class="cycle-leg-title">{{ edge.fromName }} → {{ edge.toName }}</span>
      <span v-if="edge.onLoop" class="tag write">{{ t('details.dependency.loopBadge') }}</span>
      <span class="tag">{{ t('details.dependency.refCount', { count: edge.count }, edge.count) }}</span>
    </button>
    <div v-if="isLegOpen(formatLegKey(edge))" class="cycle-leg-body">
      <DependencySiteList :sites="edge.sites" :unlisted-count="edge.unlistedSiteCount" :reset-key="`${resetKey}:${formatLegKey(edge)}`" />
    </div>
  </div>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.bulk-row {
  display: flex;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.bulk-btn {
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font-size: var(--text-xs);
  cursor: pointer;
}

.bulk-btn:hover {
  border-color: var(--accent);
  color: var(--ink);
}

.cycle-leg {
  margin-bottom: 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--card);
}

.cycle-leg-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--ink-strong);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cycle-leg-toggle:hover {
  background: var(--card-hover);
}

.cycle-leg-title {
  flex: 1;
  min-width: 0;
  font-size: var(--text-sm);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.cycle-leg-body {
  padding: 0 10px 10px;
  border-top: 1px solid var(--border);
}
</style>
