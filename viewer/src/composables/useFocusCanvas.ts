import { computed, ref, watch, type ComputedRef, type Ref } from 'vue';
import type { CanvasModel } from '../view-data/card-model';
import type { TraceDirection } from '../filter/edge-trace';
import { collapseFocusStructure } from '../filter/focus-collapse';
import { filterHiddenNeighbors, removeFocusCards } from '../filter/focus-hidden';
import { mapNeighborPaths } from '../filter/neighbor-groups';
import { listFocusVariants } from '../layout/elk-variants';
import { buildFocusStructure } from '../layout/focus-canvas';
import { buildRouteColumns } from '../layout/route-columns';
import type { CardNeighbors } from '../view-data/card-neighbors';
import type { LayoutStructure } from '../view-data/layout-groups';
import { mapCardNeighbors } from '../view-data/card-neighbors';
import type { ImpactPath } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import { normalizeRegionSpans } from '../layout/review-canvas';
import type { ReportMode } from './useCanvasNavigation';
import { resolveEdgeRoutes } from './useCanvasModel';
import { useElkLayout } from './useElkLayout';
import { useHiddenFocusCards } from './useHiddenFocusCards';

export interface FocusSources {
  report: ViewData;
  mode: Ref<ReportMode>;
  traceStarts: Ref<Map<string, TraceDirection>>;
  expandedCards: Readonly<Ref<ReadonlySet<string>>>;
  catalogPaths: ComputedRef<ImpactPath[]>;
  architecturePathKeys: Ref<Set<string>>;
  mechanism: { isMechanismView: ComputedRef<boolean>; mechanismStructure: ComputedRef<LayoutStructure | undefined> };
  shown?: Readonly<Ref<ReadonlySet<string> | undefined>>;
}

interface FocusVisibility {
  hiddenIds: ReadonlySet<string>;
  expandedGroups: ReadonlySet<string>;
  startIds: ReadonlySet<string>;
  neighborsByCard: ReadonlyMap<string, CardNeighbors> | undefined;
  pathsByCard: ReadonlyMap<string, string[]>;
  restricted: boolean;
}

function buildVisibleFocusStructure(full: LayoutStructure | undefined, isFixedView: boolean, visibility: FocusVisibility): LayoutStructure | undefined {
  if (full === undefined || isFixedView) {
    return full;
  }

  const visible = removeFocusCards(full, visibility.hiddenIds, visibility.startIds, visibility.neighborsByCard);

  if (visibility.restricted || visibility.neighborsByCard === undefined) {
    return visible;
  }

  return collapseFocusStructure(visible, {
    neighborsByCard: filterHiddenNeighbors(visibility.neighborsByCard, visibility.hiddenIds),
    pathsByCard: visibility.pathsByCard,
    expandedGroups: visibility.expandedGroups,
    startIds: visibility.startIds,
  });
}

export function useFocusCanvas(sources: FocusSources) {
  const focusPending = ref(false);
  const expandedRouteVias = ref(new Set<string>());
  const hidden = useHiddenFocusCards(sources.shown);
  const pathsByCard = computed(() => mapNeighborPaths(sources.report));
  const routePaths = computed(() => sources.catalogPaths.value.filter((path) => sources.architecturePathKeys.value.has(path.key)));
  const isRouteView = computed(() => sources.mode.value === 'architecture' && !sources.mechanism.isMechanismView.value && routePaths.value.length > 0);
  const isFixedView = computed(() => isRouteView.value || sources.mechanism.isMechanismView.value);

  watch(() => sources.traceStarts.value.size, (size) => { if (size === 0) hidden.removeAllFocusGroups(); });

  const fullStructure = computed(() => {
    if (sources.mechanism.isMechanismView.value) {
      return sources.mechanism.mechanismStructure.value;
    }

    if (isRouteView.value) {
      return buildRouteColumns(routePaths.value, sources.report, expandedRouteVias.value);
    }

    return sources.mode.value === 'architecture' && sources.traceStarts.value.size > 0
      ? buildFocusStructure({ report: sources.report, starts: sources.traceStarts.value, expandedCards: sources.expandedCards.value, shown: sources.shown?.value })
      : undefined;
  });
  const focusNeighbors = computed(() => (fullStructure.value && !isFixedView.value ? mapCardNeighbors(fullStructure.value.edges.map((edge) => [edge.source, edge.target, false, edge.kind] as const), new Map(fullStructure.value.cards.map((card) => [card.id, card]))) : undefined));
  const structure = computed(() => buildVisibleFocusStructure(fullStructure.value, isFixedView.value, {
    hiddenIds: hidden.hiddenFocusCards.value, expandedGroups: hidden.expandedFocusGroups.value, startIds: new Set(sources.traceStarts.value.keys()),
    neighborsByCard: focusNeighbors.value, pathsByCard: pathsByCard.value, restricted: sources.shown?.value !== undefined,
  }));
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

    if (!next.delete(viaId)) next.add(viaId);
    expandedRouteVias.value = next;
  }

  return { focusCanvas, focusPending, isRouteView, routeCount: computed(() => (isRouteView.value ? routePaths.value.length : 0)), toggleRouteVia, ...hidden };
}
