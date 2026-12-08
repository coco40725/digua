import { computed, watch, type ComputedRef, type Ref } from 'vue';
import { buildArchitectureOverlay, buildArchitectureStructure, type ArchitectureRequest } from '../lib/architecture-canvas';
import type { CanvasModel, CardModel } from '../lib/card-model';
import type { LaidOutCanvas } from '../lib/elk-result';
import { listFocusVariants, listPackedVariants, listReviewVariants, type Arrangement } from '../lib/elk-variants';
import type { LayoutStructure } from '../lib/layout-groups';
import type { ImpactReport } from '../lib/report-model';
import { buildReviewStructure, markRegionDepths, normalizeRegionSpans, type ReviewStructure } from '../lib/review-canvas';
import type { RegionDepths } from '../lib/review-depth';
import { resolveRowRoute } from '../lib/row-routes';
import type { ReviewChange } from '../lib/review-changes';
import type { ImpactPath, ReviewUnit } from '../lib/review-units';
import { addStructureCards } from '../lib/structure-cards';
import { buildFocusStructure } from '../lib/focus-canvas';
import type { TraceDirection } from '../lib/edge-trace';
import { filterStickyVariants } from '../lib/viewport-anchor';
import type { ReportMode } from './useCanvasNavigation';
import { useElkLayout } from './useElkLayout';

export interface CanvasSources {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  mode: Ref<ReportMode>;
  selectedUnit: ComputedRef<ReviewUnit | undefined>;
  enabledPaths: ComputedRef<ImpactPath[]>;
  catalogPaths: ComputedRef<ImpactPath[]>;
  expandedCards: Ref<Set<string>>;
  regionDepths: Ref<RegionDepths>;
  depthOverrides: Ref<Map<string, boolean>>;
  expandedModules: Ref<Set<string>>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  architecturePathKeys: Ref<Set<string>>;
  openedTables: Ref<string[]>;
  layoutPending: Ref<boolean>;
}

const SIDE_SPACE = 360;
const HEADER_SPACE = 140;

function measureCanvasRatio(): number {
  return Math.max(window.innerWidth - SIDE_SPACE, 1) / Math.max(window.innerHeight - HEADER_SPACE, 1);
}

function resolveEdgeRoutes(structure: LayoutStructure, layout: LaidOutCanvas): CanvasModel['edges'] {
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
      regionDepths: sources.regionDepths.value, depthOverrides: sources.depthOverrides.value,
    });
  });
  const isFocus = computed(() => sources.mode.value === 'architecture' && sources.traceStarts.value.size > 0);
  const focusStructure = computed(() => (isFocus.value ? buildFocusStructure({ report: sources.report, starts: sources.traceStarts.value, expandedCards: sources.expandedCards.value }) : undefined));
  const architectureStructure = computed(() => (sources.mode.value === 'architecture' && !isFocus.value ? buildArchitectureStructure(architectureRequest.value) : undefined));
  const structure = computed((): LayoutStructure | undefined => (sources.mode.value === 'architecture' ? focusStructure.value ?? architectureStructure.value : reviewStructure.value));
  const aspectRatio = measureCanvasRatio();
  const arrangementByUnit = new Map<string, Arrangement>();
  const listVariants = (current: LayoutStructure) => {
    if (sources.mode.value === 'architecture') {
      return isFocus.value ? listFocusVariants(current) : listPackedVariants(current, aspectRatio);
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

    if (focusStructure.value !== undefined) {
      return { cards: layout.cards, regions: normalizeRegionSpans(layout.regions, layout.arrangement), edges: resolveEdgeRoutes(focusStructure.value, layout).map((edge) => ({ ...edge, cardRoute: undefined })) };
    }

    if (sources.mode.value === 'architecture') {
      const current = architectureStructure.value;
      const overlay = current && buildArchitectureOverlay(current, architectureRequest.value, undefined, architecturePaths.value);

      return current && overlay && { cards: layout.cards, regions: layout.regions, edges: resolveEdgeRoutes({ ...current, edges: overlay }, layout) };
    }

    const current = reviewStructure.value;
    const regions = current && markRegionDepths(normalizeRegionSpans(layout.regions, layout.arrangement), sources.regionDepths.value, current.deepest);

    return current && regions && addStructureCards({ cards: layout.cards, edges: resolveEdgeRoutes(current, layout), regions }, sources.report, sources.openedTables.value);
  });
}
