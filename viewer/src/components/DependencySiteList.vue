<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { SystemUseKind } from '../view-data/architecture';
import type { DependencySiteItem } from '../view-data/dependency-edge-details';
import SourcePreview from './SourcePreview.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

interface SiteGroup {
  name: string;
  sites: DependencySiteItem[];
}

const props = defineProps<{
  sites: readonly DependencySiteItem[];
  unlistedCount: number;
  resetKey: string;
  autoOpenFirst?: boolean;
}>();
const state = useReviewContext();
const { t } = useI18n();
const CONTEXT_BEFORE = 3;
const CONTEXT_AFTER = 8;
const GROUP_THRESHOLD = 4;

const openSiteKey = ref<string>();
const openGroups = ref<Set<string>>(new Set());

const groups = computed<SiteGroup[]>(() => {
  const byName = new Map<string, DependencySiteItem[]>();

  for (const site of props.sites) {
    const list = byName.get(site.fromGroup) ?? [];

    list.push(site);
    byName.set(site.fromGroup, list);
  }

  return [...byName.entries()]
    .map(([name, grouped]) => ({ name, sites: grouped }))
    .sort((left, right) => right.sites.length - left.sites.length || left.name.localeCompare(right.name));
});

const isGrouped = computed(() => props.sites.length >= GROUP_THRESHOLD && groups.value.length > 1);

watch(() => props.resetKey, () => {
  const first = props.autoOpenFirst === true ? props.sites[0] : undefined;

  openSiteKey.value = first?.line !== undefined ? first.key : undefined;
  openGroups.value = new Set();
}, { immediate: true });

function toggleGroup(name: string): void {
  const next = new Set(openGroups.value);

  if (!next.delete(name)) next.add(name);
  openGroups.value = next;
}

function isGroupOpen(name: string): boolean {
  return !isGrouped.value || openGroups.value.has(name);
}

function describeGroupIcon(name: string): UiIconName {
  return isGroupOpen(name) ? 'chevron-down' : 'chevron-right';
}

function listVisibleSites(group: SiteGroup): readonly DependencySiteItem[] {
  return isGroupOpen(group.name) ? group.sites : [];
}

function toggleSiteSource(site: DependencySiteItem): void {
  openSiteKey.value = openSiteKey.value === site.key ? undefined : site.key;
}

function openSiteOwner(site: DependencySiteItem): void {
  if (site.fromSymbolId !== undefined) {
    state.select({ kind: 'symbol', id: site.fromSymbolId });
  } else if (site.fromClassKey !== undefined) {
    state.select({ kind: 'class', id: site.fromClassKey });
  }
}

function describeSiteKind(kind: SystemUseKind): string {
  return t(`canvas.dependency.cycleBreak.kinds.${kind}`);
}

function describeSiteRange(site: DependencySiteItem): { start?: number; end?: number } {
  if (site.line === undefined) return {};

  return { start: Math.max(1, site.line - CONTEXT_BEFORE), end: site.endLine ?? site.line + CONTEXT_AFTER };
}

function describeCodeToggle(site: DependencySiteItem): string {
  return t(openSiteKey.value === site.key ? 'details.dependency.hideCode' : 'details.dependency.showCode');
}

function formatSiteLocation(site: DependencySiteItem): string {
  return site.line === undefined ? (site.path ?? '') : `${site.path}:${site.line}`;
}
</script>

<template>
  <p v-if="sites.length === 0" class="empty-note">{{ t('details.dependency.noSites') }}</p>
  <div v-else class="site-groups">
    <div v-for="group in groups" :key="group.name" class="site-group">
      <button v-if="isGrouped" type="button" class="group-toggle" :aria-expanded="isGroupOpen(group.name)" @click="toggleGroup(group.name)">
        <UiIcon :name="describeGroupIcon(group.name)" :size="12" />
        <span class="group-name code">{{ group.name }}</span>
        <span class="group-count">{{ group.sites.length }}</span>
      </button>
      <ul v-if="listVisibleSites(group).length > 0" class="entries" :class="{ nested: isGrouped }">
        <li v-for="site in listVisibleSites(group)" :key="site.key" class="entry site-entry">
          <div class="site-head">
            <button v-if="site.fromSymbolId || site.fromClassKey" type="button" class="link site-names" @click="openSiteOwner(site)">
              {{ site.fromLabel }} → {{ site.toLabel }}
            </button>
            <span v-else class="site-names">{{ site.fromLabel }} → {{ site.toLabel }}</span>
            <span class="tag">{{ describeSiteKind(site.kind) }}</span>
            <span v-if="site.count > 1" class="tag">{{ site.count }}</span>
          </div>
          <div v-if="site.path" class="site-meta">
            <span class="code site-path">{{ formatSiteLocation(site) }}</span>
            <button v-if="state.served.value" type="button" class="code-toggle" :aria-pressed="openSiteKey === site.key" @click="toggleSiteSource(site)">
              {{ describeCodeToggle(site) }}
            </button>
          </div>
          <SourcePreview
            v-if="site.path && openSiteKey === site.key"
            :section-id="`dep.site.${site.key}`"
            :path="site.path"
            :start-line="describeSiteRange(site).start"
            :end-line="describeSiteRange(site).end"
          />
        </li>
      </ul>
    </div>
  </div>
  <p v-if="unlistedCount > 0" class="empty-note">{{ t('details.dependency.moreSites', { count: unlistedCount }, unlistedCount) }}</p>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.site-groups {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--subtle);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-xs);
  text-align: left;
  cursor: pointer;
}

.group-toggle:hover {
  background: var(--card-hover);
}

.group-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.group-count {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

.entries.nested {
  margin-top: 4px;
  padding-left: var(--space-3);
  border-left: 1px solid var(--border);
}

.site-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.site-names {
  font-size: var(--text-sm);
  font-weight: 500;
  text-align: left;
  overflow-wrap: anywhere;
}

.site-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.site-path {
  min-width: 0;
  color: var(--muted);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.code-toggle {
  flex-shrink: 0;
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font-size: var(--text-xs);
  cursor: pointer;
}

.code-toggle:hover,
.code-toggle[aria-pressed='true'] {
  border-color: var(--accent);
  color: var(--ink);
}

.empty-note {
  margin: var(--space-2) 0 0;
  color: var(--muted);
  font-size: var(--text-sm);
}
</style>
