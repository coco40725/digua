import { computed, ref, type ComputedRef, type Ref } from 'vue';
import type { CanvasModel } from '../lib/card-model';
import type { TraceDirection } from '../lib/edge-trace';
import { listFocusVariants } from '../lib/elk-variants';
import { buildFocusStructure } from '../lib/focus-canvas';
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
}

export function useFocusCanvas(sources: FocusSources): { focusCanvas: ComputedRef<CanvasModel | undefined>; focusPending: Ref<boolean> } {
  const focusPending = ref(false);
  const structure = computed(() => (sources.mode.value === 'architecture' && sources.traceStarts.value.size > 0
    ? buildFocusStructure({ report: sources.report, starts: sources.traceStarts.value, expandedCards: sources.expandedCards.value })
    : undefined));
  const laidOut = useElkLayout(structure, focusPending, { aspectRatio: 1, listVariants: (current) => listFocusVariants(current) });
  const focusCanvas = computed((): CanvasModel | undefined => {
    const layout = laidOut.value;
    const current = structure.value;

    if (layout === undefined || current === undefined) {
      return undefined;
    }

    return { cards: layout.cards, regions: normalizeRegionSpans(layout.regions, layout.arrangement), edges: resolveEdgeRoutes(current, layout).map((edge) => ({ ...edge, cardRoute: undefined })) };
  });

  return { focusCanvas, focusPending };
}
