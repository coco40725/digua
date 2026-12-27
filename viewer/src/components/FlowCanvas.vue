<script setup lang="ts">
import { MarkerType, VueFlow, useVueFlow, type Edge, type Node, type NodeMouseEvent, type ViewportTransform } from '@vue-flow/core';
import { computed, nextTick, ref, watch } from 'vue';
import { useRelationHover } from '../composables/useRelationHover';
import { provideCanvasContext } from '../composables/useCanvasContext';
import type { CanvasModel, CardModel, EdgeModel } from '../view-data/card-model';
import { readCardWidth } from '../layout/card-width';
import { computeStartCorner, type ViewportCorner } from '../layout/start-corner';
import { resolveEdgeSides } from '../layout/edge-sides';
import { describeEdgeClass, describeEdgeStyle, findEdgeColor } from '../layout/edge-style';
import { mergeCardEdges } from '../layout/edge-merge';
import { formatRelationMarkerId } from '../layout/relation-markers';
import { collectTracedEdges, locateTraceStart, type TraceDirection } from '../filter/edge-trace';
import { computeAnchoredViewport, createAnchor, findPlacement, type ScreenAnchor } from '../layout/viewport-anchor';
import type { RegionExtent } from '../layout/region-lanes';
import { REGION_LABELS, type Region } from '../view-data/regions';
import CanvasRegionStrip from './CanvasRegionStrip.vue';
import CardNode from './CardNode.vue';
import RegionNode from './RegionNode.vue';
import RelationEdge from './RelationEdge.vue';
import RoutedEdge from './RoutedEdge.vue';
import CanvasZoom from './CanvasZoom.vue';

const props = defineProps<{ flowId: string; canvas: CanvasModel | undefined; fitKey: string; selectedId?: string; clickableRegions?: Region[]; revealCardId?: string; revealTick?: number; hoveredId?: string; detailsFor?: (targetId: string, cardId: string) => boolean; zoom: number | undefined; fitMinZoom?: number; centerCardId?: string; viewKey?: string; startAtChange?: boolean; traceStarts?: [string, TraceDirection][] }>();
const emit = defineEmits<{ card: [cardId: string]; row: [rowId: string, cardId: string]; details: [targetId: string, cardId: string]; region: [region: Region]; toggle: [cardId: string]; structure: [cardId: string]; cardDepth: [key: string, open: boolean]; hover: [cardId: string | undefined]; zoom: [zoom: number | undefined]; pane: [] }>();
const { fitView, getViewport, setCenter, setViewport, onNodesInitialized, onViewportChangeStart, onViewportChangeEnd, dimensions } = useVueFlow(props.flowId);
const DEFAULT_ZOOM = 1;
const FIT_MIN_ZOOM = 0.85;
const TOP_MARGIN = 24;
const fixed = { draggable: false, connectable: false, selectable: false, focusable: false };
const ANCHOR_WINDOW = 3000;
const FLASH_DURATION = 1600;
const tracedIds = computed(() => new Set((props.traceStarts ?? []).map(([targetId]) => targetId)));
const traceNumbers = computed(() => new Map((props.traceStarts ?? []).map(([targetId], index) => [targetId, index + 1])));
const anchor = ref<ScreenAnchor>();
const flashedId = ref<string>();
let flashTimer: ReturnType<typeof setTimeout> | undefined;

function markAnchor(targetId: string): void {
  const placement = findPlacement(props.canvas, targetId);

  anchor.value = placement && createAnchor(targetId, placement, getViewport(), Date.now() + ANCHOR_WINDOW);
  flashedId.value = undefined;
  clearTimeout(flashTimer);
  void nextTick(() => {
    flashedId.value = targetId;
    flashTimer = setTimeout(() => (flashedId.value = undefined), FLASH_DURATION);
  });
}


const nodes = computed<Node[]>(() => [
  ...(props.canvas?.regions ?? []).map((box) => ({ id: `region:${box.key ?? box.region}`, type: 'region', position: { x: box.x, y: box.y }, zIndex: -3 + (box.level ?? 0), ...fixed })),
  ...(props.canvas?.cards ?? []).map((card) => ({ id: card.id, type: 'card', position: { x: card.x, y: card.y }, ...fixed })),
]);


const tracedFlows = computed(() => {
  const cards = props.canvas?.cards ?? [];
  const starts = (props.traceStarts ?? []).flatMap(([targetId, direction]) => {
    const point = locateTraceStart(cards, targetId);

    return point === undefined ? [] : [{ point, direction }];
  });

  return collectTracedEdges(props.canvas?.edges ?? [], starts);
});
const tracedEdges = computed(() => (props.canvas?.edges ?? []).flatMap((edge) => {
  const trace = tracedFlows.value.get(edge.id);

  return trace === undefined ? [] : [{ ...edge, focused: true, trace }];
}));
const shownEdges = computed(() => [
  ...mergeCardEdges(tracedEdges.value, cardsById.value),
  ...(props.canvas?.edges ?? []).filter((edge) => !tracedFlows.value.has(edge.id) && edge.affected === true),
]);

const cardsById = computed(() => new Map((props.canvas?.cards ?? []).map((card) => [card.id, card])));

const litIds = computed((): ReadonlySet<string> => {
  const handles = tracedEdges.value.flatMap((edge) => [edge.sourceHandle, edge.targetHandle]);
  const rowIds = handles.filter((handle) => handle.includes(':')).map((handle) => handle.slice(handle.indexOf(':') + 1));

  return new Set([...tracedEdges.value.flatMap((edge) => [edge.source, edge.target]), ...rowIds, ...tracedIds.value]);
});

const { relationRowIds, markHoveredRow, markHoveredRelation, describeRelation } = useRelationHover(computed(() => props.canvas?.edges ?? []));
const regionsById = computed(() => new Map((props.canvas?.regions ?? []).map((box) => [`region:${box.key ?? box.region}`, box])));
const regionExtents = computed((): RegionExtent[] => (props.canvas?.regions ?? [])
  .filter((box) => (box.level ?? 0) === 0 && !box.empty)
  .map((box) => ({ key: box.key ?? box.region, region: box.region, label: box.label ?? REGION_LABELS[box.region], x: box.x, y: box.y, width: box.width, height: box.height })));

provideCanvasContext({
  canvas: computed(() => props.canvas),
  cardsById,
  regionsById,
  selectedId: computed(() => props.selectedId),
  hoveredId: computed(() => props.hoveredId),
  clickableRegions: new Set(props.clickableRegions ?? []),
  pressCard: (cardId) => {
    markAnchor(cardId);
    emit('card', cardId);
  },
  pressRow: (rowId, cardId) => {
    markAnchor(cardId);
    emit('row', rowId, cardId);
  },
  hasDetails: (targetId, cardId) => props.detailsFor?.(targetId, cardId) ?? false,
  pressDetails: (targetId, cardId) => emit('details', targetId, cardId),
  pressRegion: (region) => emit('region', region),
  toggleCard: (cardId) => emit('toggle', cardId),
  toggleStructure: (cardId) => emit('structure', cardId),
  applyCardDepth: (key, open) => emit('cardDepth', key, open),
  markAnchor,
  flashedId,
  tracedIds,
  traceNumbers,
  litIds,
  relationRowIds,
  markHoveredRow,
});

const edges = computed<Edge[]>(() => shownEdges.value.map((edge) => ({
  id: edge.id, source: edge.source, target: edge.target, ...resolveEdgeSides(edge, cardsById.value), 'data': { route: edge.route, ends: edge.ends },
  type: describeEdgeType(edge), pathOptions: { borderRadius: 12, offset: 32 }, animated: edge.focused,
  class: describeEdgeClass(edge), style: { ...describeEdgeStyle(edge), ...describeRelationMarkers(edge) }, label: edge.label,
  markerEnd: edge.kind === 'foreign-key' ? undefined : { type: MarkerType.ArrowClosed, color: findEdgeColor(edge), width: 14, height: 14 },
})));

function describeEdgeType(edge: EdgeModel): string {
  if (edge.ends !== undefined) {
    return 'relation';
  }

  return edge.route ? 'routed' : 'smoothstep';
}

function describeRelationMarkers(edge: EdgeModel): { markerStart?: string; markerEnd?: string } {
  if (edge.ends === undefined) {
    return {};
  }

  return { markerStart: `url(#${formatRelationMarkerId(edge.ends.source)})`, markerEnd: `url(#${formatRelationMarkerId(edge.ends.target)})` };
}

async function placeCanvasInView(zoom: number | undefined): Promise<void> {
  await nextTick();
  await fitView(zoom === undefined ? { padding: 0.04, minZoom: props.fitMinZoom ?? FIT_MIN_ZOOM, maxZoom: DEFAULT_ZOOM } : { padding: 0.04, minZoom: zoom, maxZoom: zoom });

  const placed = getViewport();

  if (placed.x < 0 || placed.y < 0 || (props.startAtChange === true && !isPaneFitting(placed.zoom))) {
    await setViewport({ zoom: placed.zoom, ...findStartCorner(placed.zoom) });
  }
}

function isPaneFitting(zoom: number): boolean {
  const cards = props.canvas?.cards ?? [];
  const width = Math.max(...cards.map((card) => card.x + readCardWidth(card))) - Math.min(...cards.map((card) => card.x));
  const height = Math.max(...cards.map((card) => card.y + card.height)) - Math.min(...cards.map((card) => card.y));

  return width * zoom <= dimensions.value.width && height * zoom <= dimensions.value.height;
}

function findStartCorner(zoom: number): ViewportCorner {
  const cards = props.canvas?.cards ?? [];
  const tracedCard = cards.find((card) => tracedIds.value.has(card.id) || card.members.some((row) => tracedIds.value.has(row.id)));
  const [firstChange] = props.startAtChange ? cards.filter((card) => card.changed).sort((one, other) => one.x + one.y - (other.x + other.y)) : [];

  return computeStartCorner(cards, props.canvas?.regions ?? [], tracedCard ?? firstChange, zoom);
}

function saveZoom(zoom: number): void {
  emit('zoom', Math.round(zoom * 100) / 100);
}

async function placeWholeCanvas(): Promise<void> {
  emit('zoom', undefined);
  await placeCanvasInView(undefined);
}

async function focusCard(cardId: string | undefined): Promise<void> {
  await nextTick();

  const card = props.canvas?.cards.find((candidate) => candidate.id === cardId);

  if (card) {
    const targetZoom = Math.min(Math.max(getViewport().zoom, 0.9), 1.1);

    await setCenter(card.x + readCardWidth(card) / 2, card.y + Math.min(card.height, 320) / 2, { zoom: targetZoom, duration: 300 });
  }
}

const fitPending = ref(true);

const gestureStartZoom = ref(DEFAULT_ZOOM);

onViewportChangeStart((change) => {
  gestureStartZoom.value = change.zoom;
});
const savedViews = new Map<string, ViewportTransform>();

onViewportChangeEnd((change) => {
  if (Math.abs(change.zoom - gestureStartZoom.value) > 0.001) {
    saveZoom(change.zoom);
  }

  if (props.viewKey !== undefined) {
    savedViews.set(props.viewKey, change);
  }
});

async function placeView(): Promise<void> {
  const saved = props.viewKey === undefined ? undefined : savedViews.get(props.viewKey);

  if (saved === undefined) {
    await placeFitOrCenter();
  } else {
    await nextTick();
    await setViewport(saved);
  }
}

onNodesInitialized(() => {
  if (fitPending.value) {
    fitPending.value = false;
    void placeFitOrCenter();
  }
});

async function placeFitOrCenter(): Promise<void> {
  const centerId = props.centerCardId;
  const card = centerId === undefined ? undefined : cardsById.value.get(centerId);

  await placeCanvasInView(props.zoom);

  if (card !== undefined && !isPaneFitting(getViewport().zoom)) {
    await placeCardOnTop(card);
  }
}

async function placeCardOnTop(card: CardModel): Promise<void> {
  const zoom = FIT_MIN_ZOOM;

  await setViewport({ zoom, x: dimensions.value.width / 2 - (card.x + readCardWidth(card) / 2) * zoom, y: TOP_MARGIN - card.y * zoom });
}
const revealedKey = ref<string>();
const pendingFit = ref(false);

watch([() => props.revealCardId, () => props.revealTick, cardsById], ([cardId, tick, cards]) => {
  const key = `${cardId ?? ''}|${tick ?? ''}`;

  if (cardId === undefined) {
    revealedKey.value = undefined;
  } else if (revealedKey.value !== key && cards.has(cardId)) {
    revealedKey.value = key;
    pendingFit.value = false;
    void focusCard(cardId);
  }
});
watch(() => props.fitKey, () => {
  pendingFit.value = true;
  void placeView();
});

async function applyAnchor(canvas: CanvasModel | undefined): Promise<void> {
  if (pendingFit.value && canvas !== undefined && canvas.cards.length > 0) {
    pendingFit.value = false;

    const revealTarget = props.revealCardId;

    if (revealTarget !== undefined && canvas.cards.some((card) => card.id === revealTarget)) {
      await focusCard(revealTarget);
    } else {
      await placeView();
    }

    return;
  }

  const current = anchor.value;
  const placement = current && Date.now() < current.expiresAt ? findPlacement(canvas, current.targetId) : undefined;

  if (current === undefined || placement === undefined) {
    return;
  }

  await nextTick();
  await setViewport(computeAnchoredViewport(current, placement, getViewport().zoom));
}

watch(() => props.canvas, (canvas) => void applyAnchor(canvas));

const readEdgeLabel = (label: unknown) => (typeof label === 'string' ? label : undefined);

function emitPane(): void {
  markHoveredRow(undefined);
  emit('pane');
}

function emitNodeHover({ node }: NodeMouseEvent): void {
  emit('hover', node.type === 'card' ? node.id : undefined);
}

function emitHoverEnd(): void {
  emit('hover', undefined);
}

function fitWholeCanvas(): void {
  void placeWholeCanvas();
}
</script>

<template>
  <div class="flow-canvas">
    <VueFlow :id="flowId" :nodes="nodes" :edges="edges" :min-zoom="0.2" :max-zoom="2" :elevate-edges-on-select="false" :elements-selectable="false" :edges-focusable="false" :zoom-on-double-click="false" @pane-click="emitPane"
      @node-mouse-enter="emitNodeHover"
      @node-click="emitNodeHover"
      @node-mouse-leave="emitHoverEnd"
    >
      <template #node-card="{ id }">
        <CardNode :card-id="id" />
      </template>
      <template #node-region="{ id }">
        <RegionNode :node-id="id" />
      </template>
      <template #edge-relation="edgeProps">
        <RelationEdge :id="edgeProps.id" :source-x="edgeProps.sourceX" :source-y="edgeProps.sourceY" :target-x="edgeProps.targetX" :target-y="edgeProps.targetY" :source-position="edgeProps.sourcePosition" :target-position="edgeProps.targetPosition" :ends="edgeProps.data.ends" v-bind="describeRelation(edgeProps.id)" :style="edgeProps.style" @hover="markHoveredRelation(edgeProps.id, $event)" />
      </template>
      <template #edge-routed="edgeProps">
        <RoutedEdge :id="edgeProps.id" :marker-end="edgeProps.markerEnd" :route="edgeProps.data?.route" :style="edgeProps.style" :label="readEdgeLabel(edgeProps.label)" />
      </template>
    </VueFlow>
    <CanvasRegionStrip :flow-id="flowId" :extents="regionExtents" />
    <slot />
    <CanvasZoom :flow-id="flowId" :default-zoom="DEFAULT_ZOOM" @zoom="saveZoom" @fit="fitWholeCanvas" />
  </div>
</template>

<style scoped>
.flow-canvas {
  position: relative;
  isolation: isolate;
  contain: paint;
  background: var(--bg);
  flex: 1;
  min-width: 0;
  min-height: 0;
}

:deep(.vue-flow__edge-path) {
  stroke: var(--line);
  stroke-width: 1.5;
}

:deep(.vue-flow__edges:has(.relation.lit)) {
  z-index: 1 !important;
}

:deep(.is-dimmed) {
  opacity: 0.22;
}

:deep(.vue-flow__edge-textbg) {
  fill: var(--surface);
}

:deep(.vue-flow__edge-text) {
  fill: var(--text);
  font-size: 12px;
}

:deep(.vue-flow),
:deep(.vue-flow__pane) {
  background: var(--bg);
}

:deep(.vue-flow__node-region) {
  pointer-events: none;
}
</style>
