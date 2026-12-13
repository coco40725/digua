<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { findEdgeGuard } from '../filter/edge-guards';
import type { SystemUseKind } from '../view-data/architecture';
import { buildDependencyDetails } from '../view-data/dependency-edge-details';
import type { DetailTag } from '../view-data/symbol-details';
import DependencySiteList from './DependencySiteList.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const props = defineProps<{ selectionId: string }>();
const state = useReviewContext();
const { t } = useI18n();
const KIND_ORDER: readonly SystemUseKind[] = ['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps'];
const allUnits = new Map((state.report.architecture?.dependencies?.units ?? []).map((unit) => [unit.id, unit]));

const detail = computed(() => buildDependencyDetails(state.report, state.dependencyLevel.value, props.selectionId));
const edgeGuard = computed(() => {
  const current = detail.value;

  if (current === undefined || current.mode !== 'edge' || current.fromId === undefined || current.toId === undefined) {
    return undefined;
  }

  return findEdgeGuard(current.fromId, current.toId, allUnits, state.guards.value.boundarySources);
});
const openLegs = ref<Set<string>>(new Set());

const tags = computed<DetailTag[]>(() => {
  const current = detail.value;

  if (current === undefined) return [];

  const list: DetailTag[] = [];

  if (current.inCycle) list.push({ label: t('details.dependency.cycleTag'), tone: 'write' });
  if (current.violation) list.push({ label: t('details.dependency.violationTag'), tone: 'write' });

  for (const kind of KIND_ORDER) {
    const count = current.kinds[kind];

    if (count !== undefined) list.push({ label: t(`canvas.dependency.kind.${kind}`, { count }), tone: 'plain' });
  }

  return list;
});

const trail = computed(() => [t('details.dependency.trail')]);
const summary = computed(() => {
  const current = detail.value;

  if (current === undefined) return undefined;

  if (current.mode === 'cycle') {
    return t('details.dependency.cycleSummary', { members: current.cycleMembers.length, edges: current.cycleEdges.length });
  }

  return t('details.dependency.edgeSummary', { count: current.count }, current.count);
});

const otherCycleEdges = computed(() => {
  const current = detail.value;

  if (current === undefined) return [];
  if (current.mode === 'cycle') return current.cycleEdges;

  return current.cycleEdges.filter((edge) => !(edge.fromId === current.fromId && edge.toId === current.toId));
});

const cycleEdgesTitle = computed(() => t(detail.value?.mode === 'cycle' ? 'details.dependency.cycleEdgesTitle' : 'details.dependency.cycleOtherEdgesTitle'));
const formatLegKey = (edge: { fromId: string; toId: string }) => `${edge.fromId}->${edge.toId}`;

watch([() => props.selectionId, otherCycleEdges], () => {
  openLegs.value = new Set();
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
  openLegs.value = new Set(otherCycleEdges.value.map(formatLegKey));
}

function collapseAllLegs(): void {
  openLegs.value = new Set();
}

function describeLegIcon(key: string): UiIconName {
  return isLegOpen(key) ? 'chevron-down' : 'chevron-right';
}

function locateCycleMember(unitId: string): void {
  state.selectDependencyUnit(unitId);
  state.showDependencyCard({ scope: state.dependencyScope.value, card: unitId });
}
</script>

<template>
  <article v-if="detail" class="details">
    <DetailHeader :trail="trail" :title="detail.title" :tags="tags" :summary="summary" />
    <DetailSection v-if="edgeGuard" id="dependency.guard" :title="t('guards.mapGuard.drawerTitle')">
      <p v-if="edgeGuard.guarded" class="guard-status covered">{{ t('guards.mapGuard.drawerGuarded') }}</p>
      <p v-else class="guard-status uncovered">{{ t('guards.mapGuard.drawerUnguarded') }}</p>
      <p v-if="!edgeGuard.guarded" class="guard-note">{{ t('guards.mapGuard.drawerUnguardedHint') }}</p>
      <ul v-if="edgeGuard.sources.length > 0" class="entries">
        <li v-for="source in edgeGuard.sources" :key="`${source.kind}:${source.path}`" class="guard-item">
          <span class="guard-tool">{{ source.tool }}</span>
          <span class="code faint">{{ source.path }}</span>
        </li>
      </ul>
      <ul v-if="edgeGuard.matchedRules.length > 0" class="guard-rules">
        <li v-for="rule in edgeGuard.matchedRules" :key="rule" class="code">{{ rule }}</li>
      </ul>
    </DetailSection>
    <DetailSection v-if="detail.cycleLoop.length > 1" id="dependency.loop" :title="t('details.dependency.cycleLoopTitle')">
      <div class="loop-chain">
        <template v-for="(step, index) in detail.cycleLoop" :key="`${step.id}:${index}`">
          <UiIcon v-if="index > 0" name="arrow-right" :size="11" class="loop-arrow" />
          <button type="button" class="member-chip loop-step" @click="locateCycleMember(step.id)">{{ step.name }}</button>
        </template>
      </div>
    </DetailSection>
    <DetailSection v-if="detail.cycleMembers.length > 0" id="dependency.members" :title="t('details.dependency.membersTitle')" :count="detail.cycleMembers.length">
      <div class="member-chips">
        <button v-for="member in detail.cycleMembers" :key="member.id" type="button" class="member-chip" @click="locateCycleMember(member.id)">
          {{ member.name }}
        </button>
      </div>
    </DetailSection>
    <DetailSection v-if="detail.mode === 'edge'" id="dependency.sites" :title="t('details.dependency.sitesTitle')" :count="detail.sites.length">
      <DependencySiteList :sites="detail.sites" :unlisted-count="detail.unlistedSiteCount" :reset-key="selectionId" auto-open-first />
    </DetailSection>
    <DetailSection v-if="otherCycleEdges.length > 0" id="dependency.cycle-edges" :title="cycleEdgesTitle" :count="otherCycleEdges.length">
      <div v-if="otherCycleEdges.length > 1" class="bulk-row">
        <button type="button" class="bulk-btn" @click="expandAllLegs">{{ t('details.dependency.expandAll') }}</button>
        <button type="button" class="bulk-btn" @click="collapseAllLegs">{{ t('details.dependency.collapseAll') }}</button>
      </div>
      <div v-for="edge in otherCycleEdges" :key="formatLegKey(edge)" class="cycle-leg">
        <button type="button" class="cycle-leg-toggle" :aria-expanded="isLegOpen(formatLegKey(edge))" @click="toggleLeg(formatLegKey(edge))">
          <UiIcon :name="describeLegIcon(formatLegKey(edge))" :size="12" />
          <span class="cycle-leg-title">{{ edge.fromName }} → {{ edge.toName }}</span>
          <span v-if="edge.onLoop" class="tag write">{{ t('details.dependency.loopBadge') }}</span>
          <span class="tag">{{ t('details.dependency.refCount', { count: edge.count }, edge.count) }}</span>
        </button>
        <div v-if="isLegOpen(formatLegKey(edge))" class="cycle-leg-body">
          <DependencySiteList :sites="edge.sites" :unlisted-count="edge.unlistedSiteCount" :reset-key="`${selectionId}:${formatLegKey(edge)}`" />
        </div>
      </div>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
<style scoped>
.loop-chain,
.member-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.loop-arrow {
  color: var(--problem);
}

.member-chip {
  padding: 4px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--card);
  color: var(--ink);
  font-size: var(--text-xs);
  cursor: pointer;
}

.member-chip:hover {
  border-color: var(--accent);
  color: var(--ink-strong);
}

.loop-step {
  border-color: color-mix(in srgb, var(--problem) 55%, var(--border-strong));
  color: var(--ink-strong);
}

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

.guard-tool {
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--added) 16%, transparent);
  color: var(--added);
  font-size: 11px;
  font-weight: 600;
}

.guard-rules {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: var(--space-1) 0 0;
  padding: 0 0 0 var(--space-3);
  color: var(--text);
  font-size: 12px;
}
</style>
