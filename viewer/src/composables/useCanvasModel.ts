import { computed, type ComputedRef, type Ref } from 'vue';
import { collectAffectedCards } from '../lib/affected-cards';
import { buildArchitectureOverlay, buildArchitectureStructure, type ArchitectureRequest } from '../lib/architecture-canvas';
import type { CanvasModel } from '../lib/card-model';
import type { ImpactReport } from '../lib/report-model';
import type { RegionDepths } from '../lib/review-depth';
import { buildReviewCanvas } from '../lib/review-canvas';
import { resolveRowRoute } from '../lib/row-routes';
import type { ReviewChange } from '../lib/review-changes';
import type { ImpactPath, ReviewUnit } from '../lib/review-units';
import type { ReportMode } from './useCanvasNavigation';
import { useElkLayout } from './useElkLayout';

const MIN_COLUMNS = 3;
const SIDE_SPACE = 360;
const COLUMN_SPACE = 340;

export interface CanvasSources {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  mode: Ref<ReportMode>;
  selectedUnit: ComputedRef<ReviewUnit | undefined>;
  enabledPaths: ComputedRef<ImpactPath[]>;
  catalogPaths: ComputedRef<ImpactPath[]>;
  focusedPathKey: Ref<string | undefined>;
  expandedCards: Ref<Set<string>>;
  regionDepths: Ref<RegionDepths>;
  depthOverrides: Ref<Map<string, boolean>>;
  expandedModules: Ref<Set<string>>;
  architectureFocus: Ref<string | undefined>;
  architecturePathKeys: Ref<Set<string>>;
  openedTables: Ref<string[]>;
  layoutPending: Ref<boolean>;
}

export function useCanvasModel(sources: CanvasSources): ComputedRef<CanvasModel | undefined> {
  const affected = collectAffectedCards(sources.report, sources.changes);
  const columnBudget = Math.max(MIN_COLUMNS, Math.floor((window.innerWidth - SIDE_SPACE) / COLUMN_SPACE));
  const architectureRequest = computed((): ArchitectureRequest => ({
    report: sources.report, changes: sources.changes, affected, expandedModules: sources.expandedModules.value, expandedCards: sources.expandedCards.value,
  }));
  const structure = computed(() => (sources.mode.value === 'architecture' ? buildArchitectureStructure(architectureRequest.value) : undefined));
  const laidOut = useElkLayout(structure, sources.layoutPending);
  const architecturePaths = computed(() => sources.catalogPaths.value.filter((path) => sources.architecturePathKeys.value.has(path.key)));

  return computed(() => {
    if (sources.mode.value === 'architecture') {
      const layout = laidOut.value;
      const current = structure.value;
      const cardsById = new Map((layout?.cards ?? []).map((card) => [card.id, card]));

      return layout && current && {
        cards: layout.cards,
        regions: layout.regions,
        edges: buildArchitectureOverlay(current, architectureRequest.value, sources.architectureFocus.value, architecturePaths.value)
          .filter((edge) => cardsById.has(edge.source) && cardsById.has(edge.target)).map((edge) => ({ ...edge, route: resolveRowRoute(edge, layout.routes, cardsById) })),
      };
    }

    const unit = sources.selectedUnit.value;

    return unit && buildReviewCanvas({
      report: sources.report, changes: sources.changes, unit, enabledPathKeys: new Set(sources.enabledPaths.value.map((path) => path.key)),
      focusedPathKey: sources.focusedPathKey.value, expandedCards: sources.expandedCards.value, openedTables: sources.openedTables.value, columnBudget,
      regionDepths: sources.regionDepths.value, depthOverrides: sources.depthOverrides.value,
    });
  });
}
