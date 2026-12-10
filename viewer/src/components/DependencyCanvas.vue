<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { MarkerType, VueFlow, useVueFlow, type Edge, type Node, type NodeMouseEvent } from '@vue-flow/core';
import { computed, nextTick, ref, watch } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode } from '../layout/dependency-canvas';
import { routeDependencyEdges, showDependencyEdges } from '../layout/dependency-edges';
import { findDependencyLine } from '../layout/dependency-edge-style';
import type { CycleMatrixCell } from '../layout/cycle-matrix';
import { describeCycleBreak, listCutSiteLines } from '../filter/cycle-break-text';
import type { BreakEdge, DependencyEdge as DependencyLink, DependencyUnit, SystemUseKind } from '../view-data/architecture';
import { findNode } from '../view-data/lookups';
import { REGION_LABELS } from '../view-data/regions';
import CanvasLegend from './CanvasLegend.vue';
import CanvasZoom from './CanvasZoom.vue';
import DependencyCycleMatrix from './DependencyCycleMatrix.vue';
import DependencyEdge from './DependencyEdge.vue';
import DependencyExternalNode from './DependencyExternalNode.vue';
import DependencyFrameNode from './DependencyFrameNode.vue';
import DependencyUnitNode from './DependencyUnitNode.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ selectedIds: ReadonlySet<string> }>();
const emit = defineEmits<{ focus: [cardId: string] }>();
const state = useReviewContext();
const { t } = useI18n();
const FLOW_ID = 'dependencies';
const DEFAULT_ZOOM = 1;
const CLASS_PREFIX = 'class:';
const { fitView, setCenter, onNodesInitialized } = useVueFlow(FLOW_ID);
const LOCATE_DURATION_MS = 300;
const fixed = { draggable: false, connectable: false, selectable: false, focusable: false };
const allUnits = new Map((state.report.architecture?.dependencies?.units ?? []).map((unit) => [unit.id, unit]));
const config = state.report.coverage.architecture_config;
const level = computed(() => state.dependencyLevel.value);
const placedNodes = computed(() => (level.value === undefined ? [] : placeDependencyNodes(level.value)));
const hoveredId = ref<string>();
const hoveredPair = ref<CycleMatrixCell>();
const routedEdges = computed(() => (level.value === undefined ? [] : routeDependencyEdges(level.value, placedNodes.value)));
const placedEdges = computed(() => showDependencyEdges(routedEdges.value, placedNodes.value));
const KIND_ORDER: readonly SystemUseKind[] = ['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps'];

const trail = computed(() => level.value?.trail ?? []);
const cycleCount = computed(() => level.value?.cycles.length ?? 0);
const violationCount = computed(() => level.value?.edges.filter((edge) => edge.violation === true).length ?? 0);
const isRoot = computed(() => level.value?.scope === undefined);
const skippedText = computed(() => {
  const tests = level.value?.skippedTestClasses ?? 0;
  const rootFiles = level.value?.skippedRootFiles ?? 0;
  const parts = [tests > 0 ? t('canvas.dependency.skippedTests', { count: tests }, tests) : '', rootFiles > 0 ? t('canvas.dependency.skippedRootFiles', { count: rootFiles }, rootFiles) : ''].filter(Boolean);

  return isRoot.value && parts.length > 0 ? t('canvas.dependency.skipped', { parts: parts.join(t('canvas.listSeparator')) }) : '';
});
const configClasses = computed(() => ({ problem: config?.error !== undefined }));
const configText = computed(() => {
  if (config === undefined) {
    return t('canvas.dependency.config.missing');
  }

  if (config.error !== undefined) {
    return t('canvas.dependency.config.error', { path: config.path, error: config.error });
  }

  const unmatched = config.unmatched_layers ?? [];

  return unmatched.length > 0
    ? t('canvas.dependency.config.unmatched', { path: config.path, count: unmatched.length, names: unmatched.join(t('canvas.listSeparator')) }, unmatched.length)
    : t('canvas.dependency.config.checked', { path: config.path });
});

const neighborIds = computed((): ReadonlySet<string> => {
  const hovered = hoveredId.value;

  const pair = hoveredPair.value;
  const edgeEnds = hovered === undefined ? [] : (level.value?.edges ?? []).flatMap((edge) => (edge.from === hovered || edge.to === hovered ? [edge.from, edge.to] : []));

  return new Set(pair === undefined ? edgeEnds : [...edgeEnds, pair.from, pair.to]);
});

function describeNodeName(nodeId: string): string {
  const node = placedNodes.value.find((candidate) => candidate.id === nodeId);

  return node?.unit?.name ?? node?.external?.name ?? nodeId;
}

function describeEdgeTitle(edge: DependencyLink): string {
  const kinds = KIND_ORDER.flatMap((kind) => (edge.kinds[kind] === undefined ? [] : [t(`canvas.dependency.kind.${kind}`, { count: edge.kinds[kind] })]));
  const notes = edge.violation === true ? [t('canvas.dependency.edgeViolation')] : [];

  return [t('canvas.dependency.edgeTitle', { from: describeNodeName(edge.from), to: describeNodeName(edge.to), count: edge.count }, edge.count), kinds.join(' · '), ...notes].join('\n');
}

const describeMemberName = (symbolId: string) => findNode(state.report, symbolId)?.member ?? symbolId.split(':').at(-1) ?? symbolId;
const cutsByPair = computed((): ReadonlyMap<string, BreakEdge> => new Map((level.value?.cycleBreaks ?? []).flatMap((cycleBreak) => cycleBreak.edges).map((cut) => [`${cut.from}->${cut.to}`, cut])));

function describeCellTitle(edge: DependencyLink): string {
  const cut = cutsByPair.value.get(`${edge.from}->${edge.to}`);
  const cutLines = cut === undefined ? [] : listCutSiteLines(cut, describeMemberName);

  return [describeEdgeTitle(edge), ...cutLines].join('\n');
}

const cellTitles = computed((): ReadonlyMap<string, string> => new Map((level.value?.edges ?? []).filter((edge) => edge.in_cycle === true).map((edge) => [`${edge.from}->${edge.to}`, describeCellTitle(edge)])));

function describeEdgeState(placedEdge: PlacedDependencyEdge): 'lit' | 'faded' | 'rest' {
  const hovered = hoveredId.value;

  if (hovered === undefined) {
    return 'rest';
  }

  return placedEdge.edge.from === hovered || placedEdge.edge.to === hovered ? 'lit' : 'faded';
}

const NODE_TYPES: Record<PlacedDependencyNode['kind'], string> = { unit: 'unit', outside: 'unit', external: 'external', region: 'frame', cycle: 'frame', matrix: 'matrix' };
const FRAME_LAYER = -1;
const EDGE_OPACITY: Record<'lit' | 'faded' | 'rest', number> = { lit: 1, faded: 0.15, rest: 1 };

function describeNodeLayer(node: PlacedDependencyNode): number | undefined {
  return NODE_TYPES[node.kind] === 'frame' ? FRAME_LAYER : undefined;
}

const nodes = computed<Node<PlacedDependencyNode>[]>(() => placedNodes.value.map((node) => ({ id: node.id, type: NODE_TYPES[node.kind], position: { x: node.x, y: node.y }, 'data': node, zIndex: describeNodeLayer(node), ...fixed })));

function measureEdgeWidth(placedEdge: PlacedDependencyEdge, edgeState: 'lit' | 'faded' | 'rest'): number {
  const width = findDependencyLine(placedEdge.tone).width;

  return edgeState === 'lit' ? width + 1 : width;
}

function describeEdgeOpacity(edgeState: 'lit' | 'faded' | 'rest'): number {
  return EDGE_OPACITY[edgeState];
}

const edges = computed<Edge[]>(() => placedEdges.value.map((placedEdge) => {
  const line = findDependencyLine(placedEdge.tone);
  const edgeState = describeEdgeState(placedEdge);

  return {
    id: placedEdge.id, source: placedEdge.edge.from, target: placedEdge.edge.to, type: 'dependency', zIndex: placedEdge.tone === 'plain' ? 0 : 1,
    'data': { path: placedEdge.path, title: describeEdgeTitle(placedEdge.edge) },
    style: { stroke: line.color, strokeWidth: String(measureEdgeWidth(placedEdge, edgeState)), strokeDasharray: line.dash, opacity: describeEdgeOpacity(edgeState) },
    markerEnd: { type: MarkerType.ArrowClosed, color: line.color, width: 14, height: 14 },
  };
}));

const findParentName = (unit: DependencyUnit | undefined) => (unit?.parent === undefined ? undefined : allUnits.get(unit.parent)?.name);
const listCycleNames = (cycle: number | undefined) => (cycle === undefined ? '' : (level.value?.cycles[cycle] ?? []).map((unitId) => allUnits.get(unitId)?.name ?? unitId).join(t('canvas.listSeparator')));

function describeFrameLabel(node: PlacedDependencyNode): string {
  if (node.kind === 'cycle') {
    return t('canvas.dependency.cycleFrame', { number: (node.cycle ?? 0) + 1, count: node.cycleSize ?? 0 }, node.cycleSize ?? 0);
  }

  return node.region === undefined ? '' : REGION_LABELS[node.region];
}

function describeFrameDetail(node: PlacedDependencyNode): string | undefined {
  return node.kind === 'cycle' && node.cycleBreak !== undefined ? describeCycleBreak(node.cycleBreak, describeNodeName) : undefined;
}

function describeFrameHint(node: PlacedDependencyNode): string | undefined {
  return node.kind === 'cycle' ? t('canvas.dependency.cycleTitle', { number: (node.cycle ?? 0) + 1, names: listCycleNames(node.cycle) }) : undefined;
}

function openUnit(node: PlacedDependencyNode): void {
  const unit = node.unit;

  if (unit === undefined) {
    return;
  }

  if (unit.kind === 'class') {
    emit('focus', `${CLASS_PREFIX}${unit.id}`);
  } else {
    state.openDependencyScope(unit.id);
  }
}

async function placeLevelInView(): Promise<void> {
  await nextTick();

  const located = placedNodes.value.find((node) => node.id === state.dependencyCard.value);

  if (located === undefined) {
    await fitView({ padding: 0.1, maxZoom: DEFAULT_ZOOM, minZoom: 0.2 });

    return;
  }

  await setCenter(located.x + located.width / 2, located.y + located.height / 2, { zoom: DEFAULT_ZOOM, duration: LOCATE_DURATION_MS });
}

watch(placedNodes, () => void placeLevelInView(), { flush: 'post' });
watch(() => state.locateTick.value, () => void placeLevelInView(), { flush: 'post' });
onNodesInitialized(() => void placeLevelInView());
watch(() => state.dependencyScope.value, () => {
  hoveredId.value = undefined;
  hoveredPair.value = undefined;
});

function markHovered(nodeId: string): void {
  hoveredId.value = nodeId;
}

const HOVER_TYPES: ReadonlySet<string | undefined> = new Set(['unit', 'external']);

function markHoveredNode({ node }: NodeMouseEvent): void {
  if (HOVER_TYPES.has(node.type)) {
    markHovered(node.id);
  }
}

function markHoveredPair(cell: CycleMatrixCell): void {
  hoveredPair.value = cell;
}

function removePairHover(): void {
  hoveredPair.value = undefined;
}

function removeHover(): void {
  hoveredId.value = undefined;
}

function openAllTables(): void {
  state.openSchema();
}

function openRootScope(): void {
  state.openDependencyScope(null);
}

function fitLevelView(): void {
  void placeLevelInView();
}
</script>

<template>
  <div class="dependency-canvas">
    <VueFlow
      :id="FLOW_ID"
      :nodes="nodes"
      :edges="edges"
      :min-zoom="0.2"
      :max-zoom="2"
      :elements-selectable="false"
      :edges-focusable="false"
      :nodes-focusable="false"
      :zoom-on-double-click="false"
      @node-mouse-enter="markHoveredNode"
      @node-mouse-leave="removeHover"
    >
      <template #node-unit="{ data }">
        <DependencyUnitNode
          :node="data"
          :parent-name="findParentName(data.unit)"
          :selected="props.selectedIds.has(`${CLASS_PREFIX}${data.id}`)"
          :lit="neighborIds.has(data.id)"
          :located="data.id === state.dependencyCard.value"
          @press="openUnit(data)"
          @focus="markHovered(data.id)"
          @blur="removeHover"
        />
      </template>
      <template #node-frame="{ data }">
        <DependencyFrameNode :node="data" :label="describeFrameLabel(data)" :hint="describeFrameHint(data)" :detail="describeFrameDetail(data)" />
      </template>
      <template #node-matrix="{ data }">
        <DependencyCycleMatrix :node="data" :active-id="hoveredId" :pair="hoveredPair" :titles="cellTitles" @pair="markHoveredPair" @leave="removePairHover" />
      </template>
      <template #node-external="{ data }">
        <DependencyExternalNode :node="data" :lit="neighborIds.has(data.id)" :located="data.id === state.dependencyCard.value" @press="openAllTables" />
      </template>
      <template #edge-dependency="edgeProps">
        <DependencyEdge
          :id="edgeProps.id"
          :marker-end="edgeProps.markerEnd"
          :style="edgeProps.style"
          :path="edgeProps.data.path"
          :title="edgeProps.data.title"
        />
      </template>
    </VueFlow>
    <nav class="dep-trail" :aria-label="t('canvas.dependency.trail')">
      <ol>
        <li>
          <button v-if="trail.length > 0" type="button" @click="openRootScope">{{ t('canvas.dependency.root') }}</button>
          <span v-else aria-current="location">{{ t('canvas.dependency.root') }}</span>
        </li>
        <li v-for="(unit, index) in trail" :key="unit.id">
          <UiIcon name="chevron-right" :size="12" class="separator" />
          <button v-if="index < trail.length - 1" type="button" @click="state.openDependencyScope(unit.id)">{{ unit.name }}</button>
          <span v-else aria-current="location">{{ unit.name }}</span>
        </li>
      </ol>
      <p class="facts">
        <span v-if="cycleCount > 0" class="problem">{{ t('canvas.dependency.cycles', { count: cycleCount }, cycleCount) }}</span>
        <span v-if="violationCount > 0" class="problem">{{ t('canvas.dependency.violations', { count: violationCount }, violationCount) }}</span>
        <span v-if="skippedText" :title="t('canvas.dependency.skippedHint')">{{ skippedText }}</span>
        <span class="config" :class="configClasses" :title="configText">{{ configText }}</span>
      </p>
    </nav>
    <p v-if="nodes.length === 0" class="empty">{{ t('canvas.dependency.empty') }}</p>
    <CanvasLegend view="dependencies" />
    <CanvasZoom :flow-id="FLOW_ID" :default-zoom="DEFAULT_ZOOM" @fit="fitLevelView" />
  </div>
</template>

<style scoped>
.dependency-canvas {
  position: relative;
  isolation: isolate;
  contain: paint;
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}

:deep(.vue-flow),
:deep(.vue-flow__pane) {
  background: var(--bg);
}

.dep-trail {
  position: absolute;
  top: var(--space-4);
  left: var(--space-4);
  z-index: 5;
  max-width: min(640px, calc(100% - 2 * var(--space-4)));
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: 0 8px 24px var(--shadow);
}

ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-width: 0;
}

ol button,
ol span[aria-current] {
  max-width: 220px;
  overflow: hidden;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

ol button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
}

ol button:hover {
  border-color: var(--border-strong);
  background: var(--subtle);
}

ol span[aria-current] {
  color: var(--ink-strong);
  font-weight: 600;
}

.separator {
  color: var(--faint);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  margin: var(--space-1) 0 0;
  padding: 0 6px;
  color: var(--faint);
  font-size: var(--text-xs);
}

.facts .config {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.facts .problem {
  color: var(--problem);
  font-weight: 500;
}

.empty {
  position: absolute;
  inset: 40% 0 auto;
  margin: 0;
  color: var(--muted);
  text-align: center;
}
</style>
