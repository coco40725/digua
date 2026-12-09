import { computed, ref, type ComputedRef, type Ref } from 'vue';
import type { CanvasModel } from '../lib/card-model';
import type { TraceDirection } from '../lib/edge-trace';
import { listFocusVariants } from '../lib/elk-variants';
import { buildFocusStructure } from '../lib/focus-canvas';
import { buildRouteColumns } from '../lib/route-columns';
import { mapCardNeighbors } from '../lib/card-neighbors';
import { removeFocusCards } from '../lib/focus-hidden';
import type { ImpactPath } from '../lib/review-units';
import type { ImpactReport } from '../lib/report-model';
import { normalizeRegionSpans } from '../lib/review-canvas';
import type { ReportMode } from './useCanvasNavigation';
import { resolveEdgeRoutes } from './useCanvasModel';
import { useElkLayout } from './useElkLayout';

export interface FocusSources {
  report: ImpactReport;
  mode: Ref<ReportMode>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  expandedCards: Ref<Set<string>>;
  catalogPaths: ComputedRef<ImpactPath[]>;
  architecturePathKeys: Ref<Set<string>>;
}

export function useFocusCanvas(sources: FocusSources) {
  const focusPending = ref(false);
  const expandedRouteVias = ref(new Set<string>());
  const hiddenFocusCards = ref(new Set<string>());
  const routePaths = computed(() => sources.catalogPaths.value.filter((path) => sources.architecturePathKeys.value.has(path.key)));
  const isRouteView = computed(() => sources.mode.value === 'architecture' && routePaths.value.length > 0);
  const fullStructure = computed(() => {
    if (isRouteView.value) {
      return buildRouteColumns(routePaths.value, sources.report, expandedRouteVias.value);
    }

    return sources.mode.value === 'architecture' && sources.traceStarts.value.size > 0
      ? buildFocusStructure({ report: sources.report, starts: sources.traceStarts.value, expandedCards: sources.expandedCards.value })
      : undefined;
  });
  const structure = computed(() => fullStructure.value && (isRouteView.value ? fullStructure.value : removeFocusCards(fullStructure.value, hiddenFocusCards.value, new Set(sources.traceStarts.value.keys()))));
  const focusNeighbors = computed(() => {
    const full = fullStructure.value;

    return full && !isRouteView.value ? mapCardNeighbors(full.edges.map((edge) => [edge.source, edge.target, false, edge.kind] as const), new Map(full.cards.map((card) => [card.id, card]))) : undefined;
  });
  const laidOut = useElkLayout(structure, focusPending, { aspectRatio: 1, listVariants: (current) => listFocusVariants(current) });
  const focusCanvas = computed((): CanvasModel | undefined => {
    const layout = laidOut.value;
    const current = structure.value;

    if (layout === undefined || current === undefined) {
      return undefined;
    }

    return { cards: layout.cards, regions: normalizeRegionSpans(layout.regions, layout.arrangement), edges: resolveEdgeRoutes(current, layout).map((edge) => ({ ...edge, cardRoute: undefined })), neighbors: focusNeighbors.value };
  });

  function toggleRouteVia(viaId: string): void {
    const next = new Set(expandedRouteVias.value);

    if (!next.delete(viaId)) {
      next.add(viaId);
    }

    expandedRouteVias.value = next;
  }

  function toggleFocusCard(cardId: string): void {
    const next = new Set(hiddenFocusCards.value);

    if (!next.delete(cardId)) {
      next.add(cardId);
    }

    hiddenFocusCards.value = next;
  }

  function removeHiddenFocusCards(cardIds: readonly string[]): void {
    hiddenFocusCards.value = new Set([...hiddenFocusCards.value].filter((cardId) => !cardIds.includes(cardId)));
  }

  const routeCount = computed(() => (isRouteView.value ? routePaths.value.length : 0));

  return { focusCanvas, focusPending, isRouteView, routeCount, toggleRouteVia, hiddenFocusCards, toggleFocusCard, removeHiddenFocusCards };
}
