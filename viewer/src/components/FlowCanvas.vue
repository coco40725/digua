<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { MarkerType, VueFlow, useVueFlow, type Edge, type Node, type ViewportTransform } from '@vue-flow/core';
import { computed, nextTick, ref, watch } from 'vue';
import { provideCanvasContext } from '../composables/useCanvasContext';
import type { CanvasModel, CardModel } from '../lib/card-model';
import { readCardWidth } from '../lib/card-width';
import { resolveEdgeSides } from '../lib/edge-sides';
import { describeEdgeClass, describeEdgeStyle, findEdgeColor } from '../lib/edge-style';
import { mergeCardEdges } from '../lib/edge-merge';
import { collectTracedEdges, locateTraceStart, type TraceDirection } from '../lib/edge-trace';
import { computeAnchoredViewport, createAnchor, findPlacement, type ScreenAnchor } from '../lib/viewport-anchor';
import type { Region } from '../lib/regions';
import CardNode from './CardNode.vue';
import RegionNode from './RegionNode.vue';
import RoutedEdge from './RoutedEdge.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ flowId: string; canvas: CanvasModel | undefined; fitKey: string; selectedId?: string; clickableRegions?: Region[]; revealCardId?: string; revealTick?: number; hoveredId?: string; detailsFor?: (targetId: string, cardId: string) => boolean; zoom: number | undefined; viewKey?: string; startAtChange?: boolean; traceStarts?: [string, TraceDirection][] }>();
const emit = defineEmits<{ card: [cardId: string]; row: [rowId: string, cardId: string]; details: [targetId: string, cardId: string]; region: [region: Region]; toggle: [cardId: string]; structure: [cardId: string]; cardDepth: [key: string, open: boolean]; hover: [cardId: string | undefined]; zoom: [zoom: number | undefined]; pane: [] }>();
const { t } = useI18n();
const { fitView, getViewport, setCenter, setViewport, zoomIn, zoomOut, onNodesInitialized, onViewportChangeStart, onViewportChangeEnd, viewport, dimensions } = useVueFlow(props.flowId);
const DEFAULT_ZOOM = 1;
const FIT_MIN_ZOOM = 0.85;
const EDGE_GAP = 24;
const CARD_GAP = 240;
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

const regionsById = computed(() => new Map((props.canvas?.regions ?? []).map((box) => [`region:${box.key ?? box.region}`, box])));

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
});

const edges = computed<Edge[]>(() => shownEdges.value.map((edge) => ({
  id: edge.id, source: edge.source, target: edge.target, ...resolveEdgeSides(edge, cardsById.value), 'data': { route: edge.route },
  type: edge.route ? 'routed' : 'smoothstep', pathOptions: { borderRadius: 12, offset: 32 }, animated: edge.focused,
  class: describeEdgeClass(edge), style: { ...describeEdgeStyle(edge) }, label: edge.label,
  markerEnd: edge.kind === 'foreign-key' ? undefined : { type: MarkerType.ArrowClosed, color: findEdgeColor(edge), width: 14, height: 14 },
})));

async function placeCanvasInView(zoom: number | undefined): Promise<void> {
  await nextTick();
  await fitView(zoom === undefined ? { padding: 0.04, minZoom: FIT_MIN_ZOOM, maxZoom: DEFAULT_ZOOM } : { padding: 0.04, minZoom: zoom, maxZoom: zoom });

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

function findTopmostCard(cards: readonly CardModel[]): CardModel | undefined {
  return [...cards].sort((one, other) => one.y - other.y || one.x - other.x)[0];
}

function findStartCorner(zoom: number): { x: number; y: number } {
  const cards = props.canvas?.cards ?? [];
  const [firstChange] = props.startAtChange ? cards.filter((card) => card.changed).sort((one, other) => one.x + one.y - (other.x + other.y)) : [];
  const target = firstChange ?? findTopmostCard(cards);

  if (target === undefined) {
    return { x: EDGE_GAP, y: EDGE_GAP };
  }

  const left = Math.min(...cards.map((card) => card.x));
  const top = Math.min(...cards.map((card) => card.y));

  return { x: EDGE_GAP - Math.max(left, target.x - CARD_GAP) * zoom, y: EDGE_GAP - Math.max(top, target.y - CARD_GAP) * zoom };
}

function saveZoom(zoom: number): void {
  emit('zoom', Math.round(zoom * 100) / 100);
}

async function applyZoomStep(step: typeof zoomIn): Promise<void> {
  await step({ duration: 150 });
  saveZoom(getViewport().zoom);
}

async function applyDefaultZoom(): Promise<void> {
  saveZoom(DEFAULT_ZOOM);
  await setViewport({ ...getViewport(), zoom: DEFAULT_ZOOM });
}

async function placeWholeCanvas(): Promise<void> {
  emit('zoom', undefined);
  await placeCanvasInView(undefined);
}

async function focusCard(cardId: string | undefined): Promise<void> {
  await nextTick();

  const card = props.canvas?.cards.find((candidate) => candidate.id === cardId);

  if (card) {
    await setCenter(card.x + readCardWidth(card) / 2, card.y + Math.min(card.height, 320) / 2, { zoom: Math.max(getViewport().zoom, 0.9), duration: 300 });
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
    await placeCanvasInView(props.zoom);
  } else {
    await nextTick();
    await setViewport(saved);
  }
}

onNodesInitialized(() => {
  if (fitPending.value) {
    fitPending.value = false;
    void placeCanvasInView(props.zoom);
  }
});
const revealedKey = ref<string>();

watch([() => props.revealCardId, () => props.revealTick, cardsById], ([cardId, tick, cards]) => {
  const key = `${cardId ?? ''}|${tick ?? ''}`;

  if (cardId === undefined) {
    revealedKey.value = undefined;
  } else if (revealedKey.value !== key && cards.has(cardId)) {
    revealedKey.value = key;
    void focusCard(cardId);
  }
});
watch(() => props.fitKey, () => void placeView());

async function applyAnchor(canvas: CanvasModel | undefined): Promise<void> {
  const current = anchor.value;
  const placement = current && Date.now() < current.expiresAt ? findPlacement(canvas, current.targetId) : undefined;

  if (current === undefined || placement === undefined) {
    return;
  }

  await nextTick();
  await setViewport(computeAnchoredViewport(current, placement, getViewport().zoom));
}

watch(() => props.canvas, (canvas) => void applyAnchor(canvas));
</script>

<template>
  <div class="flow-canvas">
    <VueFlow :id="flowId" :nodes="nodes" :edges="edges" :min-zoom="0.2" :max-zoom="2" :elevate-edges-on-select="false" :elements-selectable="false" :edges-focusable="false" :zoom-on-double-click="false" @pane-click="emit('pane')"
      @node-mouse-enter="({ node }) => emit('hover', node.type === 'card' ? node.id : undefined)"
      @node-mouse-leave="emit('hover', undefined)"
    >
      <template #node-card="{ id }">
        <CardNode :card-id="id" />
      </template>
      <template #node-region="{ id }">
        <RegionNode :node-id="id" />
      </template>
      <template #edge-routed="edgeProps">
        <RoutedEdge :id="edgeProps.id" :marker-end="edgeProps.markerEnd" :route="edgeProps.data?.route" :style="edgeProps.style" :label="typeof edgeProps.label === 'string' ? edgeProps.label : undefined" />
      </template>
    </VueFlow>
    <slot />
    <div class="zoom" role="group" :aria-label="t('canvas.zoom.group')">
      <button :aria-label="t('canvas.zoom.zoomIn')" :title="t('canvas.zoom.zoomIn')" @click="void applyZoomStep(zoomIn)">＋</button>
      <button :aria-label="t('canvas.zoom.zoomOut')" :title="t('canvas.zoom.zoomOut')" @click="void applyZoomStep(zoomOut)">－</button>
      <button class="percent" :title="t('canvas.zoom.resetTitle')" :aria-label="t('canvas.zoom.reset')" @click="void applyDefaultZoom()">{{ Math.round(viewport.zoom * 100) }}%</button>
      <button :aria-label="t('canvas.zoom.fit')" :title="t('canvas.zoom.fit')" @click="void placeWholeCanvas()"><UiIcon name="fit" /></button>
    </div>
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

.zoom {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--surface);
}

.zoom button {
  width: 48px;
  height: 30px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.zoom .percent {
  font-size: var(--text-xs);
}

.zoom button:last-child {
  border-bottom: 0;
}

:deep(.vue-flow__edge-path) {
  stroke: var(--line);
  stroke-width: 1.5;
}

:deep(.vue-flow__edge.animated .vue-flow__edge-path) {
  animation: edge-flow 32s linear infinite;
}

@keyframes edge-flow {
  to {
    stroke-dashoffset: -360;
  }
}

@media (prefers-reduced-motion: reduce) {
  :deep(.vue-flow__edge.animated .vue-flow__edge-path) {
    animation: none;
  }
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
