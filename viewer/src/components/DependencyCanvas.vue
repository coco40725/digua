<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { MarkerType, VueFlow, useVueFlow, type Edge, type Node, type NodeMouseEvent } from '@vue-flow/core';
import { computed, nextTick, ref, watch } from 'vue';
import { useDependencyText } from '../composables/useDependencyText';
import { useReviewContext } from '../composables/useReviewState';
import type { BoundaryItem } from '../filter/dependency-boundary';
import { describePinnedEdgeDirection, isEdgeMatchedByPins } from '../filter/dependency-selection';
import { findEdgeGuard } from '../filter/edge-guards';
import { placeBoundedNodes, splitBoundedLevel } from '../layout/bounded-canvas';
import { placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode } from '../layout/dependency-canvas';
import { routeDependencyEdges, showDependencyEdges } from '../layout/dependency-edges';
import { describeDependencyEdgeVisual, type EdgeDirection } from '../layout/edge-style';
import { formatOutsideKey } from '../layout/outside-names';
import type { RegionExtent } from '../layout/region-lanes';
import type { DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { formatCycleSelectionId, formatEdgeSelectionId } from '../view-data/dependency-edge-details';
import { REGION_LABELS } from '../view-data/regions';
import CanvasLegend from './CanvasLegend.vue';
import CanvasRegionStrip from './CanvasRegionStrip.vue';
import CanvasZoom from './CanvasZoom.vue';
import DependencyBoundaryStrip from './DependencyBoundaryStrip.vue';
import DependencyEdge from './DependencyEdge.vue';
import DependencyExplorerView from './DependencyExplorerView.vue';
import DependencyExternalNode from './DependencyExternalNode.vue';
import DependencyFrameNode from './DependencyFrameNode.vue';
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
const text = useDependencyText(state.report);
const isRoot = computed(() => level.value?.scope === undefined);
const isExplorer = computed(() => !isRoot.value && state.dependencyLayout.value === 'explorer');
const isGraph = computed(() => !isExplorer.value);
const bounded = computed(() => (level.value === undefined || isRoot.value || !isGraph.value ? undefined : splitBoundedLevel(level.value)));
const drawnLevel = computed(() => bounded.value?.level ?? level.value);
const placedNodes = computed(() => {
  if (level.value === undefined || !isGraph.value) {
    return [];
  }

  return bounded.value === undefined ? placeDependencyNodes(level.value) : placeBoundedNodes(bounded.value);
});
const hoveredId = ref<string>();
const pinnedIds = state.dependencyPinnedIds;
const hoveredItem = ref<BoundaryItem>();
const pinnedItem = ref<BoundaryItem>();
const activeItem = computed(() => hoveredItem.value ?? pinnedItem.value);
const expandedIds = ref<ReadonlySet<string>>(new Set());
const routedEdges = computed(() => (drawnLevel.value === undefined || !isGraph.value ? [] : routeDependencyEdges(drawnLevel.value, placedNodes.value)));
const placedEdges = computed(() => showDependencyEdges(routedEdges.value, placedNodes.value));

const neighborIds = computed((): ReadonlySet<string> => {
  const edgeEnds = (drawnLevel.value?.edges ?? []).flatMap((edge) => (isEdgeMatchedByPins(edge, pinnedIds.value, hoveredId.value) ? [edge.from, edge.to] : []));
  const itemEnds = activeItem.value?.insideIds ?? [];
  const activeEnds = hoveredId.value === undefined ? [...pinnedIds.value.keys()] : [hoveredId.value];

  return new Set([...activeEnds, ...edgeEnds, ...itemEnds]);
});

const litItemKeys = computed((): ReadonlySet<string> => {
  const activeSet = hoveredId.value === undefined ? pinnedIds.value : new Map([[hoveredId.value, 'both' as const]]);
  const boundaryItems = [...(bounded.value?.boundary.users ?? []), ...(bounded.value?.boundary.used ?? [])];
  const touched = activeSet.size === 0 ? [] : boundaryItems.filter((item) => item.insideIds.some((id) => activeSet.has(id)));

  return new Set([...touched, ...(activeItem.value === undefined ? [] : [activeItem.value])].map(formatOutsideKey));
});

const hasHighlight = computed(() => hoveredId.value !== undefined || pinnedIds.value.size > 0 || activeItem.value !== undefined);

function isCardDimmed(nodeId: string): boolean {
  return hasHighlight.value && !neighborIds.value.has(nodeId);
}

function describeEdgeState(placedEdge: PlacedDependencyEdge): 'lit' | 'faded' | 'rest' {
  if (hoveredId.value === undefined && pinnedIds.value.size === 0) {
    return hasHighlight.value ? 'faded' : 'rest';
  }

  return isEdgeMatchedByPins(placedEdge.edge, pinnedIds.value, hoveredId.value) ? 'lit' : 'faded';
}

const NODE_TYPES: Record<PlacedDependencyNode['kind'], string> = { unit: 'unit', outside: 'unit', external: 'external', region: 'frame', cycle: 'frame', shelf: 'frame', strip: 'strip' };
const FRAME_LAYER = -1;
const EXPANDED_LAYER = 10;
const EDGE_OPACITY: Record<'lit' | 'faded' | 'rest', number> = { lit: 1, faded: 0.04, rest: 1 };

function describeNodeLayer(node: PlacedDependencyNode): number | undefined {
  if (expandedIds.value.has(node.id)) {
    return EXPANDED_LAYER;
  }

  return NODE_TYPES[node.kind] === 'frame' ? FRAME_LAYER : undefined;
}

const nodes = computed<Node<PlacedDependencyNode>[]>(() => placedNodes.value.map((node) => ({ id: node.id, type: NODE_TYPES[node.kind], position: { x: node.x, y: node.y }, 'data': node, zIndex: describeNodeLayer(node), ...fixed })));
const regionExtents = computed((): RegionExtent[] => placedNodes.value.flatMap((node) => (node.kind === 'region' && node.region !== undefined ? [{ key: node.id, region: node.region, label: describeFrameLabel(node), x: node.x, y: node.y, width: node.width, height: node.height }] : [])));

function describeEdgeDirection(placedEdge: PlacedDependencyEdge): EdgeDirection | undefined {
  return describePinnedEdgeDirection(placedEdge.edge, pinnedIds.value, hoveredId.value);
}

const LIT_EDGE_LAYER = 2;
const UNGUARDED_OPACITY = 0.22;

function describeEdgeLayer(placedEdge: PlacedDependencyEdge, edgeState: 'lit' | 'faded' | 'rest'): number {
  if (edgeState === 'lit') {
    return LIT_EDGE_LAYER;
  }

  return placedEdge.tone === 'plain' ? 0 : 1;
}

function describeEdgeGuardTitle(placedEdge: PlacedDependencyEdge): { guarded: boolean; title: string } {
  const baseTitle = text.describeEdgeTitle(placedEdge.edge);
  const boundaryRules = state.guards.value.boundaryRules;

  if (boundaryRules.length === 0) {
    return { guarded: false, title: baseTitle };
  }

  const guard = findEdgeGuard(placedEdge.edge, boundaryRules);
  const ruleNames = guard.rules.map((rule) => rule.name).join(t('canvas.listSeparator'));
  const suffix = guard.guarded ? t('guards.mapGuard.edgeGuardedTip', { rules: ruleNames }) : t('guards.mapGuard.edgeUnguardedTip');

  return { guarded: guard.guarded, title: `${baseTitle} · ${suffix}` };
}

function resolveGuardStroke(placedEdge: PlacedDependencyEdge, edgeState: 'lit' | 'faded' | 'rest', guarded: boolean, color: string): { color: string; opacity: number } {
  if (!state.showBoundaryGuards.value || edgeState === 'faded' || placedEdge.tone !== 'plain') {
    return { color, opacity: EDGE_OPACITY[edgeState] };
  }

  if (guarded) {
    return { color: 'var(--added)', opacity: 1 };
  }

  return { color, opacity: edgeState === 'lit' ? 0.45 : UNGUARDED_OPACITY };
}

const edges = computed<Edge[]>(() => placedEdges.value
  .map((placedEdge) => ({ placedEdge, edgeState: describeEdgeState(placedEdge) }))
  .sort((one, other) => describeEdgeLayer(one.placedEdge, one.edgeState) - describeEdgeLayer(other.placedEdge, other.edgeState))
  .map(({ placedEdge, edgeState }) => {
    const visual = describeDependencyEdgeVisual(placedEdge.tone, edgeState === 'lit' ? describeEdgeDirection(placedEdge) : undefined);
    const guardInfo = describeEdgeGuardTitle(placedEdge);
    const stroke = resolveGuardStroke(placedEdge, edgeState, guardInfo.guarded, visual.color);

    return {
      id: placedEdge.id, source: placedEdge.edge.from, target: placedEdge.edge.to, type: 'dependency', zIndex: 0,
      animated: visual.animated,
      'data': { edgeKey: formatEdgeSelectionId(placedEdge.edge.from, placedEdge.edge.to), path: placedEdge.path, title: guardInfo.title },
      style: { stroke: stroke.color, strokeWidth: String(visual.width), ...(visual.dash ? { strokeDasharray: visual.dash } : {}), opacity: stroke.opacity },
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke.color, width: 14, height: 14 },
    };
  }));

const findParentName = (unit: DependencyUnit | undefined) => (unit?.parent === undefined ? undefined : allUnits.get(unit.parent)?.name);
const listCycleNames = (cycle: number | undefined) => (cycle === undefined ? '' : (level.value?.cycles[cycle] ?? []).map((unitId) => allUnits.get(unitId)?.name ?? unitId).join(t('canvas.listSeparator')));
const findOutside = (nodeId: string) => bounded.value?.names.byCard.get(nodeId);
const legendView = computed(() => (isExplorer.value ? 'dependency-explorer' : 'dependencies'));
const litName = computed(() => (activeItem.value === undefined ? undefined : formatOutsideKey(activeItem.value)));
const pinnedKey = computed(() => (pinnedItem.value === undefined ? undefined : formatOutsideKey(pinnedItem.value)));

function togglePinned(nodeId: string): void {
  pinnedItem.value = undefined;
  const added = state.toggleDependencyUnit(nodeId);

  state.dependencyCard.value = added ? nodeId : state.dependencyPinnedId.value;
}

function togglePinnedItem(item: BoundaryItem): void {
  state.removeAllDependencyUnits();
  pinnedItem.value = pinnedKey.value === formatOutsideKey(item) ? undefined : item;
}

function removePinned(): void {
  state.removeAllDependencyUnits();
  state.dependencyCard.value = undefined;
  pinnedItem.value = undefined;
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

function findPlacedTarget(nodesList: readonly PlacedDependencyNode[], targetId: string | undefined): PlacedDependencyNode | undefined {
  if (targetId === undefined) {
    return undefined;
  }

  return nodesList.find((node) => node.id === targetId)
    ?? nodesList.find((node) => node.strip?.entries.some((entry) => entry.unit?.id === targetId || entry.external?.id === targetId));
}

async function placeLevelInView(): Promise<void> {
  await nextTick();

  const located = findPlacedTarget(placedNodes.value, state.dependencyCard.value);

  if (located === undefined) {
    await fitView({ padding: 0.1, maxZoom: DEFAULT_ZOOM, minZoom: 0.2 });

    return;
  }

  await setCenter(located.x + located.width / 2, located.y + located.height / 2, { zoom: DEFAULT_ZOOM, duration: LOCATE_DURATION_MS });
}

watch(placedNodes, () => void placeLevelInView(), { flush: 'post' });
watch(() => state.locateTick.value, () => void placeLevelInView(), { flush: 'post' });
onNodesInitialized(() => void placeLevelInView());
watch(() => [state.dependencyScope.value, state.dependencyLayout.value], () => {
  hoveredId.value = undefined;
  hoveredItem.value = undefined;
  pinnedItem.value = undefined;
  expandedIds.value = new Set();
});

const HOVER_TYPES: ReadonlySet<string | undefined> = new Set(['unit', 'external']);
const markHovered = (nodeId: string) => { hoveredId.value = nodeId; };
const markHoveredNode = ({ node }: NodeMouseEvent) => { if (HOVER_TYPES.has(node.type)) markHovered(node.id); };
const markHoveredItem = (item: BoundaryItem | undefined) => { hoveredItem.value = item; };
const showEdgeDetail = (selectionId: string) => { state.select({ kind: 'dependency', id: selectionId }); };
const showClassDetails = (unit: DependencyUnit | undefined) => { if (unit !== undefined) state.select({ kind: 'class', id: unit.id }); };
const showCycleDetail = (cycleIndex: number) => { state.select({ kind: 'dependency', id: formatCycleSelectionId(cycleIndex) }); };
const removeHover = () => { hoveredId.value = undefined; };
function openExternalGroup(external: ExternalGroup | undefined): void {
  if (external === undefined || external.kind === 'database') {
    state.openSchema();

    return;
  }

  state.select({ kind: 'external', id: external.kind === 'service' ? external.name : external.id });
}
const selectExplorerCard = (unitId: string) => {
  state.addDependencyUnit(unitId);
  state.dependencyCard.value = unitId;
};
const fitLevelView = () => { void placeLevelInView(); };
</script>

<template>
  <div class="dependency-canvas" :class="{ matrix: !isGraph }">
    <VueFlow
      v-if="isGraph"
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
      @pane-click="removePinned"
    >
      <template #node-unit="{ data }">
        <DependencyUnitNode
          :node="data"
          :parent-name="findParentName(data.unit)"
          :selected="props.selectedIds.has(`${CLASS_PREFIX}${data.id}`)"
          :lit="neighborIds.has(data.id)"
          :dimmed="isCardDimmed(data.id)"
          :pinned="pinnedIds.has(data.id)"
          :located="data.id === state.dependencyCard.value"
          :detailed="bounded !== undefined"
          :outside="findOutside(data.id)"
          :expanded="expandedIds.has(data.id)"
          :lit-name="litName"
          @pin="togglePinned(data.id)"
          @press="openDependencyUnit(data.unit)"
          @details="showClassDetails(data.unit)"
          @toggle="toggleExpanded(data.id)"
          @detail="showEdgeDetail"
          @focusin="markHovered(data.id)"
          @focusout="removeHover"
        />
      </template>
      <template #node-frame="{ data }">
        <DependencyFrameNode :node="data" :label="describeFrameLabel(data)" :hint="describeFrameHint(data)" @pick-cycle="showCycleDetail" />
      </template>
      <template #node-strip="{ data }">
        <DependencyBoundaryStrip :node="data" :lit-keys="litItemKeys" :dimmed="hasHighlight" :pinned-key="pinnedKey" :prefix="describeStripPrefix(data)" @pin="togglePinnedItem" @hover="markHoveredItem" @press="openBoundaryItem" />
      </template>
      <template #node-external="{ data }">
        <DependencyExternalNode
          :node="data"
          :lit="neighborIds.has(data.id)"
          :dimmed="isCardDimmed(data.id)"
          :pinned="pinnedIds.has(data.id)"
          :located="data.id === state.dependencyCard.value"
          @pin="togglePinned(data.id)"
          @press="openExternalGroup(data.external)"
          @focusin="markHovered(data.id)"
          @focusout="removeHover"
        />
      </template>
      <template #edge-dependency="edgeProps">
        <DependencyEdge
          :id="edgeProps.id"
          :edge-key="edgeProps.data.edgeKey"
          :marker-end="edgeProps.markerEnd"
          :style="edgeProps.style"
          :path="edgeProps.data.path"
          :title="edgeProps.data.title"
          @pick="showEdgeDetail"
        />
      </template>
    </VueFlow>
    <CanvasRegionStrip v-if="isGraph" :flow-id="FLOW_ID" :extents="regionExtents" />
    <DependencyExplorerView
      v-if="isExplorer && level"
      :level="level"
      :selected-ids="props.selectedIds"
      :located-id="state.dependencyCard.value"
      :locate-tick="state.locateTick.value"
      @focus-unit="selectExplorerCard"
      @open-unit="openDependencyUnit"
      @open-boundary="openBoundaryItem"
    />
    <p v-if="isGraph && nodes.length === 0" class="empty">{{ t('canvas.dependency.empty') }}</p>
    <CanvasLegend :view="legendView" />
    <CanvasZoom v-if="isGraph" :flow-id="FLOW_ID" :default-zoom="DEFAULT_ZOOM" @fit="fitLevelView" />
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
