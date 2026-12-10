import { computed, watch, type ComputedRef, type Ref } from 'vue';
import type { CanvasModel, CardModel } from '../view-data/card-model';
import { compactColumns } from '../layout/column-compaction';
import type { LaidOutCanvas } from '../layout/elk-result';
import { listReviewVariants, type Arrangement } from '../layout/elk-variants';
import type { LayoutStructure } from '../view-data/layout-groups';
import type { ViewData } from '../view-data/view-data';
import { buildReviewStructure, normalizeRegionSpans, type ReviewStructure } from '../layout/review-canvas';
import { resolveRowRoute } from '../layout/row-routes';
import type { ReviewChange } from '../view-data/review-changes';
import type { ImpactPath, ReviewUnit } from '../view-data/review-units';
import { addStructureCards } from '../layout/structure-cards';
import { filterStickyVariants } from '../layout/viewport-anchor';
import type { ReportMode } from './useCanvasNavigation';
import { useElkLayout } from './useElkLayout';

export interface CanvasSources {
  report: ViewData;
  changes: readonly ReviewChange[];
  mode: Ref<ReportMode>;
  selectedUnit: ComputedRef<ReviewUnit | undefined>;
  enabledPaths: ComputedRef<ImpactPath[]>;
  expandedCards: Ref<Set<string>>;
  depthOverrides: Ref<Map<string, boolean>>;
  cardPins: Ref<Map<string, string>>;
  changesOnly: Ref<boolean>;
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
  const reviewStructure = computed((): ReviewStructure | undefined => {
    const unit = sources.mode.value === 'review' ? sources.selectedUnit.value : undefined;

    return unit && buildReviewStructure({
      report: sources.report, changes: sources.changes, unit, enabledPathKeys: new Set(sources.enabledPaths.value.map((path) => path.key)),
      expandedCards: sources.expandedCards.value,
      depthOverrides: sources.depthOverrides.value,
      changesOnly: sources.changesOnly.value, pins: sources.changesOnly.value ? sources.cardPins.value : undefined,
    });
  });
  const aspectRatio = measureCanvasRatio();
  const arrangementByUnit = new Map<string, Arrangement>();
  const listVariants = (current: LayoutStructure) => filterStickyVariants(listReviewVariants(current, aspectRatio), arrangementByUnit.get(sources.selectedUnit.value?.key ?? ''));
  const laidOut = useElkLayout(reviewStructure, sources.layoutPending, { aspectRatio, listVariants });

  watch(laidOut, (layout) => {
    const unitKey = sources.selectedUnit.value?.key;

    if (unitKey !== undefined && layout?.arrangement !== undefined && !arrangementByUnit.has(unitKey)) {
      arrangementByUnit.set(unitKey, layout.arrangement);
    }
  });

  return computed(() => {
    const layout = laidOut.value;
    const current = reviewStructure.value;

    if (layout === undefined || current === undefined) {
      return undefined;
    }

    const compacted = compactColumns(layout, current.groups);
    const regions = normalizeRegionSpans(compacted.regions, layout.arrangement);

    return { ...addStructureCards({ cards: compacted.cards, edges: resolveEdgeRoutes(current, compacted), regions }, sources.report, sources.openedTables.value), hiddenCount: current.hiddenCount, neighbors: current.neighbors };
  });
}
