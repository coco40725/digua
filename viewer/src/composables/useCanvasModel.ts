import { computed, watch, type ComputedRef, type Ref } from 'vue';
import { buildArchitectureOverlay, buildArchitectureStructure, type ArchitectureRequest } from '../layout/architecture-canvas';
import type { CanvasModel, CardModel } from '../view-data/card-model';
import { compactColumns } from '../layout/column-compaction';
import type { LaidOutCanvas } from '../layout/elk-result';
import { listPackedVariants, listReviewVariants, type Arrangement } from '../layout/elk-variants';
import type { LayoutStructure } from '../view-data/layout-groups';
import type { ViewData } from '../view-data/view-data';
import { buildReviewStructure, normalizeRegionSpans, type ReviewStructure } from '../layout/review-canvas';
import { resolveRowRoute } from '../layout/row-routes';
import { markOffRouteCards, listRouteMapCards } from '../filter/route-map-marks';
import type { ReviewChange } from '../view-data/review-changes';
import type { ImpactPath, ReviewUnit } from '../view-data/review-units';
import { addStructureCards } from '../layout/structure-cards';
import type { TraceDirection } from '../filter/edge-trace';
import { filterStickyVariants } from '../layout/viewport-anchor';
import type { ReportMode } from './useCanvasNavigation';
import { useElkLayout } from './useElkLayout';

export interface CanvasSources {
  report: ViewData;
  changes: readonly ReviewChange[];
  mode: Ref<ReportMode>;
  selectedUnit: ComputedRef<ReviewUnit | undefined>;
  enabledPaths: ComputedRef<ImpactPath[]>;
  catalogPaths: ComputedRef<ImpactPath[]>;
  expandedCards: Ref<Set<string>>;
  depthOverrides: Ref<Map<string, boolean>>;
  expandedModules: Ref<Set<string>>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  cardPins: Ref<Map<string, string>>;
  changesOnly: Ref<boolean>;
  architecturePathKeys: Ref<Set<string>>;
  openedTables: Ref<string[]>;
  layoutPending: Ref<boolean>;
}

const SIDE_SPACE = 360;
const HEADER_SPACE = 140;

function measureCanvasRatio(): number {
  return Math.max(window.innerWidth - SIDE_SPACE, 1) / Math.max(window.innerHeight - HEADER_SPACE, 1);
}

export function resolveEdgeRoutes(structure: LayoutStructure, layout: LaidOutCanvas): CanvasModel['edges'] {
  const cardsById = new Map<string, CardModel>(layout.cards.map((card) => [card.id, card]));

  return structure.edges
    .filter((edge) => cardsById.has(edge.source) && cardsById.has(edge.target))
    .map((edge) => ({ ...edge, route: resolveRowRoute(edge, layout.routes, cardsById), cardRoute: layout.routes.get(edge.id) ?? layout.routes.get(edge.routeKey ?? edge.id) }));
}

export function useCanvasModel(sources: CanvasSources): ComputedRef<CanvasModel | undefined> {
  const architectureRequest = computed((): ArchitectureRequest => ({
    report: sources.report, expandedModules: sources.expandedModules.value, expandedCards: sources.expandedCards.value,
  }));
  const reviewStructure = computed((): ReviewStructure | undefined => {
    const unit = sources.selectedUnit.value;

    return unit && buildReviewStructure({
      report: sources.report, changes: sources.changes, unit, enabledPathKeys: new Set(sources.enabledPaths.value.map((path) => path.key)),
      expandedCards: sources.expandedCards.value,
      depthOverrides: sources.depthOverrides.value,
      changesOnly: sources.changesOnly.value, pins: sources.changesOnly.value ? sources.cardPins.value : undefined,
    });
  });
  const architectureStructure = computed(() => (sources.mode.value === 'architecture' ? buildArchitectureStructure(architectureRequest.value) : undefined));
  const structure = computed((): LayoutStructure | undefined => (sources.mode.value === 'architecture' ? architectureStructure.value : reviewStructure.value));
  const aspectRatio = measureCanvasRatio();
  const arrangementByUnit = new Map<string, Arrangement>();
  const listVariants = (current: LayoutStructure) => {
    if (sources.mode.value === 'architecture') {
      return listPackedVariants(current, aspectRatio);
    }

    return filterStickyVariants(listReviewVariants(current, aspectRatio), arrangementByUnit.get(sources.selectedUnit.value?.key ?? ''));
  };
  const laidOut = useElkLayout(structure, sources.layoutPending, { aspectRatio, listVariants });

  watch(laidOut, (layout) => {
    const unitKey = sources.selectedUnit.value?.key;

    if (sources.mode.value === 'review' && unitKey !== undefined && layout?.arrangement !== undefined && !arrangementByUnit.has(unitKey)) {
      arrangementByUnit.set(unitKey, layout.arrangement);
    }
  });
  const architecturePaths = computed(() => sources.catalogPaths.value.filter((path) => sources.architecturePathKeys.value.has(path.key)));

  return computed(() => {
    const layout = laidOut.value;

    if (layout === undefined) {
      return undefined;
    }

    if (sources.mode.value === 'architecture') {
      const current = architectureStructure.value;
      const routes = architecturePaths.value;
      const overlay = current && buildArchitectureOverlay(current, architectureRequest.value, undefined);
      const cards = current && routes.length > 0 ? markOffRouteCards(layout.cards, listRouteMapCards(routes, current.anchors, sources.report)) : layout.cards;

      return current && overlay && { cards, regions: layout.regions, edges: resolveEdgeRoutes({ ...current, edges: overlay }, layout), anchors: current.anchors };
    }

    const current = reviewStructure.value;
    const compacted = current && compactColumns(layout, current.groups);
    const regions = compacted && normalizeRegionSpans(compacted.regions, layout.arrangement);

    return current && compacted && regions && { ...addStructureCards({ cards: compacted.cards, edges: resolveEdgeRoutes(current, compacted), regions }, sources.report, sources.openedTables.value), hiddenCount: current.hiddenCount, neighbors: current.neighbors };
  });
}
