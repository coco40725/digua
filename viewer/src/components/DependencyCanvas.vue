<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { MarkerType, VueFlow, useVueFlow, type Edge, type Node, type NodeMouseEvent } from '@vue-flow/core';
import { computed, nextTick, ref, watch } from 'vue';
import { useDependencyText } from '../composables/useDependencyText';
import { useReviewContext } from '../composables/useReviewState';
import type { BoundaryItem } from '../filter/dependency-boundary';
import { placeBoundedNodes, splitBoundedLevel } from '../layout/bounded-canvas';
import { placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode, type PlacedDependencyTrunk } from '../layout/dependency-canvas';
import { routeDependencyEdges, showDependencyEdges } from '../layout/dependency-edges';
import { findDependencyLine } from '../layout/dependency-edge-style';
import { formatOutsideKey } from '../layout/outside-names';
import type { CycleMatrixCell } from '../layout/cycle-matrix';
import type { MatrixHeader } from '../layout/dependency-matrix';
import type { DependencyUnit } from '../view-data/architecture';
import { REGION_LABELS } from '../view-data/regions';
import CanvasLegend from './CanvasLegend.vue';
import CanvasZoom from './CanvasZoom.vue';
import DependencyBoundaryStrip from './DependencyBoundaryStrip.vue';
import DependencyCycleMatrix from './DependencyCycleMatrix.vue';
import DependencyEdge from './DependencyEdge.vue';
import DependencyTrunk from './DependencyTrunk.vue';
import DependencyEdgeDetail from './DependencyEdgeDetail.vue';
import DependencyExternalNode from './DependencyExternalNode.vue';
import DependencyFrameNode from './DependencyFrameNode.vue';
import DependencyMatrixView from './DependencyMatrixView.vue';
import DependencyUnitNode from './DependencyUnitNode.vue';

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
const level = computed(() => state.dependencyLevel.value);
const text = useDependencyText(state.report, level);
const isRoot = computed(() => level.value?.scope === undefined);
const isMatrix = computed(() => !isRoot.value && state.dependencyLayout.value === 'matrix');
const bounded = computed(() => (level.value === undefined || isRoot.value || isMatrix.value ? undefined : splitBoundedLevel(level.value)));
const drawnLevel = computed(() => bounded.value?.level ?? level.value);
const placedNodes = computed(() => {
  if (level.value === undefined || isMatrix.value) {
    return [];
  }

  return bounded.value === undefined ? placeDependencyNodes(level.value) : placeBoundedNodes(bounded.value);
});
const hoveredId = ref<string>();
const hoveredPair = ref<CycleMatrixCell>();
const hoveredItem = ref<BoundaryItem>();
const edgeDetail = ref<string>();
const pinnedItem = ref<BoundaryItem>();
const activeItem = computed(() => hoveredItem.value ?? pinnedItem.value);
const expandedIds = ref<ReadonlySet<string>>(new Set());
const routedEdges = computed(() => (drawnLevel.value === undefined || isMatrix.value ? [] : routeDependencyEdges(drawnLevel.value, placedNodes.value)));
const placedLines = computed(() => showDependencyEdges(routedEdges.value, placedNodes.value));
const placedEdges = computed(() => placedLines.value.edges);

const neighborIds = computed((): ReadonlySet<string> => {
  const hovered = hoveredId.value;
  const pair = hoveredPair.value;
  const edgeEnds = hovered === undefined ? [] : (drawnLevel.value?.edges ?? []).flatMap((edge) => (edge.from === hovered || edge.to === hovered ? [edge.from, edge.to] : []));
  const itemEnds = activeItem.value?.insideIds ?? [];

  return new Set([...edgeEnds, ...itemEnds, ...(pair === undefined ? [] : [pair.from, pair.to])]);
});

const litItemKeys = computed((): ReadonlySet<string> => {
  const hovered = hoveredId.value;
  const boundaryItems = [...(bounded.value?.boundary.users ?? []), ...(bounded.value?.boundary.used ?? [])];
  const touched = hovered === undefined ? [] : boundaryItems.filter((item) => item.insideIds.includes(hovered));

  return new Set([...touched, ...(activeItem.value === undefined ? [] : [activeItem.value])].map(formatOutsideKey));
});

const cellTitles = computed((): ReadonlyMap<string, string> => new Map((level.value?.edges ?? []).filter((edge) => edge.in_cycle === true).map((edge) => [`${edge.from}->${edge.to}`, text.describeCellTitle(edge)])));

function describeEdgeState(placedEdge: PlacedDependencyEdge): 'lit' | 'faded' | 'rest' {
  const hovered = hoveredId.value;

  if (hovered === undefined) {
    return 'rest';
  }

  return placedEdge.edge.from === hovered || placedEdge.edge.to === hovered ? 'lit' : 'faded';
}

const NODE_TYPES: Record<PlacedDependencyNode['kind'], string> = { unit: 'unit', outside: 'unit', external: 'external', region: 'frame', cycle: 'frame', shelf: 'frame', matrix: 'matrix', strip: 'strip' };
const FRAME_LAYER = -1;
const EXPANDED_LAYER = 10;
const EDGE_OPACITY: Record<'lit' | 'faded' | 'rest', number> = { lit: 1, faded: 0.15, rest: 1 };

function describeNodeLayer(node: PlacedDependencyNode): number | undefined {
  if (expandedIds.value.has(node.id)) {
    return EXPANDED_LAYER;
  }

  return NODE_TYPES[node.kind] === 'frame' ? FRAME_LAYER : undefined;
}

const nodes = computed<Node<PlacedDependencyNode>[]>(() => placedNodes.value.map((node) => ({ id: node.id, type: NODE_TYPES[node.kind], position: { x: node.x, y: node.y }, 'data': node, zIndex: describeNodeLayer(node), ...fixed })));

function measureEdgeWidth(placedEdge: PlacedDependencyEdge, edgeState: 'lit' | 'faded' | 'rest'): number {
  const width = findDependencyLine(placedEdge.tone).width;

  return edgeState === 'lit' ? width + 1 : width;
}

const TRUNK_EXTRA_WIDTH = 1;
const TRUNK_MAX_EXTRA = 3;

function describeTrunkState(trunk: PlacedDependencyTrunk, edgesById: ReadonlyMap<string, PlacedDependencyEdge>): 'lit' | 'faded' | 'rest' {
  const states = trunk.edgeIds.flatMap((edgeId) => {
    const member = edgesById.get(edgeId);

    return member === undefined ? [] : [describeEdgeState(member)];
  });

  return states.find((edgeState) => edgeState !== 'faded') ?? 'faded';
}

function toTrunkEdge(trunk: PlacedDependencyTrunk, edgesById: ReadonlyMap<string, PlacedDependencyEdge>): Edge[] {
  const first = edgesById.get(trunk.edgeIds[0] ?? '');
  const line = findDependencyLine('plain');
  const trunkState = describeTrunkState(trunk, edgesById);
  const width = line.width + TRUNK_EXTRA_WIDTH * Math.min(trunk.count - 1, TRUNK_MAX_EXTRA) + (trunkState === 'lit' ? 1 : 0);

  return first === undefined
    ? []
    : [{ id: trunk.id, source: first.edge.from, target: first.edge.to, type: 'trunk', zIndex: 0, 'data': { path: trunk.path }, style: { stroke: line.color, strokeWidth: String(width), opacity: EDGE_OPACITY[trunkState] } }];
}

const trunkEdges = computed<Edge[]>(() => {
  const edgesById = new Map(placedEdges.value.map((placedEdge) => [placedEdge.id, placedEdge]));

  return placedLines.value.trunks.flatMap((trunk) => toTrunkEdge(trunk, edgesById));
});

const lineEdges = computed<Edge[]>(() => placedEdges.value.map((placedEdge) => {
  const line = findDependencyLine(placedEdge.tone);
  const edgeState = describeEdgeState(placedEdge);

  return {
    id: placedEdge.id, source: placedEdge.edge.from, target: placedEdge.edge.to, type: 'dependency', zIndex: placedEdge.tone === 'plain' ? 0 : 1,
    'data': { path: placedEdge.path, title: text.describeEdgeTitle(placedEdge.edge) },
    style: { stroke: line.color, strokeWidth: String(measureEdgeWidth(placedEdge, edgeState)), strokeDasharray: line.dash, opacity: EDGE_OPACITY[edgeState] },
    markerEnd: { type: MarkerType.ArrowClosed, color: line.color, width: 14, height: 14 },
  };
}));

const edges = computed<Edge[]>(() => [...lineEdges.value, ...trunkEdges.value]);

const findParentName = (unit: DependencyUnit | undefined) => (unit?.parent === undefined ? undefined : allUnits.get(unit.parent)?.name);
const listCycleNames = (cycle: number | undefined) => (cycle === undefined ? '' : (level.value?.cycles[cycle] ?? []).map((unitId) => allUnits.get(unitId)?.name ?? unitId).join(t('canvas.listSeparator')));
const findOutside = (nodeId: string) => bounded.value?.names.byCard.get(nodeId);
const legendView = computed(() => (isMatrix.value ? 'dependency-matrix' : 'dependencies'));
const litName = computed(() => (activeItem.value === undefined ? undefined : formatOutsideKey(activeItem.value)));
const pinnedKey = computed(() => (pinnedItem.value === undefined ? undefined : formatOutsideKey(pinnedItem.value)));

function togglePinnedItem(item: BoundaryItem): void {
  pinnedItem.value = pinnedKey.value === formatOutsideKey(item) ? undefined : item;
}
const stripPrefix = computed(() => bounded.value?.names.prefix ?? '');
const prefixStripId = computed(() => (bounded.value?.boundary.users.length === 0 ? 'strip:used' : 'strip:users'));

function describeStripPrefix(node: PlacedDependencyNode): string | undefined {
  return node.id === prefixStripId.value && stripPrefix.value !== '' ? stripPrefix.value : undefined;
}

function toggleExpanded(nodeId: string): void {
  const next = new Set(expandedIds.value);

  if (!next.delete(nodeId)) {
    next.add(nodeId);
  }

  expandedIds.value = next;
}

function describeFrameLabel(node: PlacedDependencyNode): string {
  if (node.kind === 'cycle') {
    return t('canvas.dependency.cycleFrame', { number: (node.cycle ?? 0) + 1, count: node.cycleSize ?? 0 }, node.cycleSize ?? 0);
  }

  if (node.kind === 'shelf') {
    return t('canvas.dependency.shelf');
  }

  return node.region === undefined ? '' : REGION_LABELS[node.region];
}

function describeFrameHint(node: PlacedDependencyNode): string | undefined {
  if (node.kind === 'shelf') {
    return t('canvas.dependency.shelfTitle');
  }

  return node.kind === 'cycle' ? t('canvas.dependency.cycleTitle', { number: (node.cycle ?? 0) + 1, names: listCycleNames(node.cycle) }) : undefined;
}

function openDependencyUnit(unit: DependencyUnit | undefined): void {
  if (unit === undefined) {
    return;
  }

  if (unit.kind === 'class') {
    emit('focus', `${CLASS_PREFIX}${unit.id}`);
  } else {
    state.openDependencyScope(unit.id);
  }
}

function openBoundaryItem(item: BoundaryItem): void {
  if (item.unit === undefined) {
    state.openSchema();
  } else {
    openDependencyUnit(item.unit);
  }
}

function openMatrixHeader(header: MatrixHeader): void {
  if (header.item === undefined) {
    openDependencyUnit(header.card?.unit);
  } else {
    openBoundaryItem(header.item);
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
watch(() => [state.dependencyScope.value, isMatrix.value], () => {
  hoveredId.value = undefined;
  hoveredPair.value = undefined;
  hoveredItem.value = undefined;
  pinnedItem.value = undefined;
  expandedIds.value = new Set();
  edgeDetail.value = undefined;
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

function markHoveredItem(item: BoundaryItem | undefined): void {
  hoveredItem.value = item;
}

function removePairHover(): void {
  hoveredPair.value = undefined;
}

function showEdgeDetail(text: string): void {
  edgeDetail.value = text;
}

function hideEdgeDetail(): void {
  edgeDetail.value = undefined;
}

function removeHover(): void {
  hoveredId.value = undefined;
}

function openAllTables(): void {
  state.openSchema();
}

function fitLevelView(): void {
  void placeLevelInView();
}
</script>

<template>
  <div class="dependency-canvas" :class="{ matrix: isMatrix }">
    <VueFlow
      v-if="!isMatrix"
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
      @node-click="markHoveredNode"
      @node-mouse-leave="removeHover"
    >
      <template #node-unit="{ data }">
        <DependencyUnitNode
          :node="data"
          :parent-name="findParentName(data.unit)"
          :selected="props.selectedIds.has(`${CLASS_PREFIX}${data.id}`)"
          :lit="neighborIds.has(data.id)"
          :located="data.id === state.dependencyCard.value"
          :detailed="bounded !== undefined"
          :outside="findOutside(data.id)"
          :expanded="expandedIds.has(data.id)"
          :lit-name="litName"
          @press="openDependencyUnit(data.unit)"
          @toggle="toggleExpanded(data.id)"
          @detail="showEdgeDetail"
          @focusin="markHovered(data.id)"
          @focusout="removeHover"
        />
      </template>
      <template #node-frame="{ data }">
        <DependencyFrameNode :node="data" :label="describeFrameLabel(data)" :hint="describeFrameHint(data)" />
      </template>
      <template #node-matrix="{ data }">
        <DependencyCycleMatrix :node="data" :active-id="hoveredId" :pair="hoveredPair" :titles="cellTitles" @pair="markHoveredPair" @leave="removePairHover" @detail="showEdgeDetail" />
      </template>
      <template #node-strip="{ data }">
        <DependencyBoundaryStrip :node="data" :lit-keys="litItemKeys" :pinned-key="pinnedKey" :prefix="describeStripPrefix(data)" @pin="togglePinnedItem" @hover="markHoveredItem" @press="openBoundaryItem" />
      </template>
      <template #node-external="{ data }">
        <DependencyExternalNode :node="data" :lit="neighborIds.has(data.id)" :located="data.id === state.dependencyCard.value" @press="openAllTables" />
      </template>
      <template #edge-trunk="trunkProps">
        <DependencyTrunk :id="trunkProps.id" :style="trunkProps.style" :path="trunkProps.data.path" />
      </template>
      <template #edge-dependency="edgeProps">
        <DependencyEdge
          :id="edgeProps.id"
          :marker-end="edgeProps.markerEnd"
          :style="edgeProps.style"
          :path="edgeProps.data.path"
          :title="edgeProps.data.title"
          @pick="showEdgeDetail"
        />
      </template>
    </VueFlow>
    <DependencyEdgeDetail v-if="edgeDetail !== undefined && !isMatrix" :text="edgeDetail" @close="hideEdgeDetail" />
    <DependencyMatrixView
      v-if="isMatrix && level"
      :level="level"
      :selected-ids="props.selectedIds"
      :located-id="state.dependencyCard.value"
      :locate-tick="state.locateTick.value"
      @open="openMatrixHeader"
    />
    <p v-if="!isMatrix && nodes.length === 0" class="empty">{{ t('canvas.dependency.empty') }}</p>
    <CanvasLegend :view="legendView" />
    <CanvasZoom v-if="!isMatrix" :flow-id="FLOW_ID" :default-zoom="DEFAULT_ZOOM" @fit="fitLevelView" />
  </div>
</template>

<style scoped>
.dependency-canvas {
  position: relative;
  isolation: isolate;
  contain: paint;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}

.dependency-canvas > :deep(.vue-flow) {
  flex: 1;
  height: auto;
  min-height: 0;
}

:deep(.vue-flow),
:deep(.vue-flow__pane) {
  background: var(--bg);
}

.empty {
  position: absolute;
  inset: 40% 0 auto;
  margin: 0;
  color: var(--muted);
  text-align: center;
}
</style>
