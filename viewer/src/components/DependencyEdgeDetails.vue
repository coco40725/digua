<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { findEdgeGuard } from '../filter/edge-guards';
import type { SystemUseKind } from '../view-data/architecture';
import { buildCycleRoute } from '../view-data/cycle-route';
import { buildDependencyDetails } from '../view-data/dependency-edge-details';
import type { DetailTag } from '../view-data/symbol-details';
import CycleRouteSummary from './CycleRouteSummary.vue';
import DependencyCycleLegs from './DependencyCycleLegs.vue';
import DependencySiteList from './DependencySiteList.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ selectionId: string }>();
const state = useReviewContext();
const { t } = useI18n();
const KIND_ORDER: readonly SystemUseKind[] = ['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps', 'runs'];

const detail = computed(() => buildDependencyDetails(state.report, state.dependencyLevel.value, props.selectionId));
const cycleRoute = computed(() => {
  const index = detail.value?.cycleIndex;

  return index === undefined ? undefined : buildCycleRoute(state.report, state.dependencyLevel.value, state.dependencyScope.value, index);
});
const edgeGuard = computed(() => {
  const current = detail.value;

  if (current === undefined || current.mode !== 'edge' || current.fromId === undefined || current.toId === undefined) {
    return undefined;
  }

  const edge = state.dependencyLevel.value?.edges.find((candidate) => candidate.from === current.fromId && candidate.to === current.toId);

  return state.guards.value.boundaryRules.length === 0 ? undefined : findEdgeGuard(edge, state.guards.value.boundaryRules);
});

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
      <ul v-if="edgeGuard.rules.length > 0" class="entries">
        <li v-for="rule in edgeGuard.rules" :key="`${rule.config}:${rule.name}`" class="guard-item">
          <span class="guard-tool code">{{ rule.name }}</span>
          <span v-if="rule.comment" class="faint">{{ rule.comment }}</span>
          <span class="code faint">{{ rule.config }}</span>
        </li>
      </ul>
      <template v-if="edgeGuard.violatedRules.length > 0">
        <p class="guard-status uncovered">{{ t('guards.mapGuard.drawerViolated') }}</p>
        <ul class="guard-rules">
          <li v-for="rule in edgeGuard.violatedRules" :key="`${rule.config}:${rule.name}`" class="code">{{ rule.name }}</li>
        </ul>
      </template>
    </DetailSection>
    <DetailSection v-if="cycleRoute" id="dependency.route" :title="t('details.dependency.cycleRoute.title')">
      <CycleRouteSummary :route="cycleRoute" />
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
      <DependencyCycleLegs :edges="otherCycleEdges" :reset-key="selectionId" />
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
