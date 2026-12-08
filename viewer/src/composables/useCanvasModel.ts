import { computed, type ComputedRef, type Ref } from 'vue';
import { buildArchitectureOverlay, buildArchitectureStructure, type ArchitectureRequest } from '../lib/architecture-canvas';
import type { CanvasModel, CardModel } from '../lib/card-model';
import type { LaidOutCanvas } from '../lib/elk-result';
import { listPackedVariants } from '../lib/elk-variants';
import type { LayoutStructure } from '../lib/layout-groups';
import type { ImpactReport } from '../lib/report-model';
import { resolveRowRoute } from '../lib/row-routes';
import type { ReviewChange } from '../lib/review-changes';
import { listChangeTones, listReviewExpansion, filterReport } from '../lib/review-map';
import type { ImpactPath, ReviewUnit } from '../lib/review-units';
import { addStructureCards } from '../lib/structure-cards';
import type { TraceDirection } from '../lib/edge-trace';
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
  depthOverrides: Ref<Map<string, boolean>>;
  expandedModules: Ref<Set<string>>;
  collapsedReviewModules: Ref<Set<string>>;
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
  const changeTones = listChangeTones(sources.report, sources.changes);
  const reviewRequest = computed((): ArchitectureRequest | undefined => {
    if (sources.mode.value !== 'review' || sources.selectedUnit.value === undefined) {
      return undefined;
    }

    const narrowed = filterReport(sources.report, sources.enabledPaths.value);
    const expanded = [...listReviewExpansion(narrowed)].filter((key) => !sources.collapsedReviewModules.value.has(key));

    return { report: narrowed, expandedModules: new Set(expanded), expandedCards: sources.expandedCards.value, changeTones };
  });
  const activeRequest = computed(() => (sources.mode.value === 'architecture' ? architectureRequest.value : reviewRequest.value));
  const architectureStructure = computed(() => (activeRequest.value ? buildArchitectureStructure(activeRequest.value) : undefined));
  const structure = computed((): LayoutStructure | undefined => architectureStructure.value);
  const aspectRatio = measureCanvasRatio();
  const listVariants = (current: LayoutStructure) => listPackedVariants(current, aspectRatio);
  const laidOut = useElkLayout(structure, sources.layoutPending, { aspectRatio, listVariants });
  const architecturePaths = computed(() => sources.catalogPaths.value.filter((path) => sources.architecturePathKeys.value.has(path.key)));

  return computed(() => {
    const layout = laidOut.value;
    const current = architectureStructure.value;
    const request = activeRequest.value;

    if (layout === undefined || current === undefined || request === undefined) {
      return undefined;
    }

    const paths = sources.mode.value === 'architecture' ? architecturePaths.value : [];
    const overlay = buildArchitectureOverlay(current, request, undefined, paths);
    const canvas = { cards: layout.cards, regions: layout.regions, edges: resolveEdgeRoutes({ ...current, edges: overlay }, layout) };

    return sources.mode.value === 'review' ? addStructureCards(canvas, sources.report, sources.openedTables.value) : canvas;
  });
}
