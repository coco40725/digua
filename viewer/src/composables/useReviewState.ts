import { computed, inject, provide, ref, watch, type ComputedRef, type InjectionKey } from 'vue';
import type { ImpactPath, ReviewUnits } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import { buildArchitectureGuards, type GuardFinding } from '../filter/architecture-guards';
import { buildSchemaSummaries } from '../filter/schema-browser';
import { formatCycleSelectionId } from '../view-data/dependency-edge-details';
import { listReviewChanges } from '../view-data/review-changes';
import { buildReviewUnits } from '../view-data/review-units';
import { isSameTableName } from '../view-data/schema-tables';
import { buildPlaceRules } from '../place/place-rules';
import { useCanvasModel } from './useCanvasModel';
import { useFocusCanvas } from './useFocusCanvas';
import { useAgentRestriction } from './useAgentRestriction';
import { useCanvasNavigation } from './useCanvasNavigation';
import { useCardLocator } from './useCardLocator';
import { useDependencyMap } from './useDependencyMap';
import { useEntryCatalog } from './useEntryCatalog';
import { useFileTree } from './useFileTree';
import { useLayoutPrefs } from './useLayoutPrefs';
import { useMechanismView } from './useMechanismView';
import { usePathChoice } from './usePathChoice';
import { usePlace, type PlaceStore } from './usePlace';
import { usePlaceHistory } from './usePlaceHistory';
import { useUnitSelection } from './useUnitSelection';

export type ReviewState = ReturnType<typeof createReviewState>;

const REVIEW_STATE: InjectionKey<ReviewState> = Symbol('review-state');

function useSchemaBrowserState(report: ViewData, navigation: ReturnType<typeof useCanvasNavigation>, layout: ReturnType<typeof useLayoutPrefs>) {
  const schemaSummaries = computed(() => buildSchemaSummaries(report));
  const activeSchemaTable = computed(() => {
    const requested = navigation.schemaFocus.value;

    if (requested === undefined) return schemaSummaries.value[0]?.name;

    return schemaSummaries.value.find((entry) => isSameTableName(entry.name, requested))?.name ?? schemaSummaries.value[0]?.name;
  });

  watch(navigation.schemaOpen, (open) => {
    if (open) {
      layout.leftTab.value = 'canvas';
      layout.listCollapsed.value = false;
    }
  });

  function openFocusOnly(targetId: string): void {
    navigation.selectOnlyStart(targetId);
    navigation.closeSchema();
    layout.canvasTab.value = 'focus';
    layout.canvasPanelView.value = 'focus';
    layout.leftTab.value = 'canvas';
    layout.listCollapsed.value = false;
  }

  return { schemaSummaries, activeSchemaTable, openFocusOnly };
}

function useAgentFocusCanvas(report: ViewData, navigation: ReturnType<typeof useCanvasNavigation> & { place: PlaceStore }, layout: ReturnType<typeof useLayoutPrefs>, catalog: { catalogPaths: ComputedRef<ImpactPath[]>; mechanism: ReturnType<typeof useMechanismView> }) {
  const agent = useAgentRestriction({
    ...navigation,
    canvasTab: layout.canvasTab,
    onApplied: (primaryCardId) => {
      layout.canvasPanelView.value = 'focus';
      if (primaryCardId !== undefined) {
        navigation.showReviewCard(primaryCardId);
      }
    },
  });
  const focus = useFocusCanvas({ report, mode: navigation.mode, traceStarts: navigation.traceStarts, expandedCards: agent.focusExpandedCards, catalogPaths: catalog.catalogPaths, architecturePathKeys: navigation.architecturePathKeys, mechanism: catalog.mechanism, shown: agent.agentShown });
  const showFocus = computed(() => navigation.mode.value === 'architecture' && (navigation.traceStarts.value.size > 0 || focus.isRouteView.value || catalog.mechanism.isMechanismView.value));
  const isFocusTabActive = computed(() => showFocus.value && layout.focusLayout.value === 'tabs' && layout.canvasTab.value === 'focus');
  const isSplitFocus = computed(() => showFocus.value && layout.focusLayout.value === 'split');
  const activeCanvasView = computed<'level' | 'focus' | 'schema'>(() => {
    if (navigation.schemaOpen.value) return 'schema';
    if (navigation.mode.value !== 'architecture') return 'focus';
    if (!showFocus.value) return 'level';
    if (layout.focusLayout.value === 'tabs') return layout.canvasTab.value === 'focus' ? 'focus' : 'level';

    return layout.canvasPanelView.value;
  });

  watch(
    () => [navigation.mode.value, navigation.place.dependencyScope.value, navigation.place.dependencyLayout.value] as const,
    ([mode, scope, currentLayout]) => {
      if (mode === 'architecture' && !navigation.schemaOpen.value && scope !== null && currentLayout === 'explorer' && layout.leftTab.value !== 'files') {
        layout.leftTab.value = 'canvas';
        layout.canvasPanelView.value = 'level';
      }
    },
    { immediate: true },
  );

  return { ...agent, ...focus, ...catalog.mechanism, showFocus, isFocusTabActive, isSplitFocus, activeCanvasView };
}

function useUnitView(units: ReviewUnits, place: PlaceStore, navigation: ReturnType<typeof useCanvasNavigation>) {
  const unitSelection = useUnitSelection(units, place);
  const pathChoice = usePathChoice();
  const enabledPaths = computed(() => unitSelection.selectedUnit.value?.paths.filter((path) => !pathChoice.disabledPathKeys.value.has(path.key)) ?? []);

  function openUnitView(key: string | undefined): void {
    navigation.select(undefined);
    pathChoice.selectFirstPath([...units.page, ...units.api].find((unit) => unit.key === key)?.paths ?? []);
  }

  function selectUnit(key: string | undefined): void {
    unitSelection.selectedKey.value = key;
    openUnitView(key);
  }

  watch(unitSelection.selectedKey, openUnitView, { immediate: true });

  return { ...unitSelection, ...pathChoice, enabledPaths, selectUnit };
}

function useGuardsState(
  report: ViewData,
  navigation: ReturnType<typeof useCanvasNavigation>,
  layout: ReturnType<typeof useLayoutPrefs>,
  dependencyMap: ReturnType<typeof useDependencyMap>,
) {
  const guards = computed(() => buildArchitectureGuards(report));
  const checksOpen = ref(false);
  const showBoundaryGuards = ref(false);
  const selectedCheckId = ref('cycles');
  const openFindingGroups = ref(new Map<string, boolean>());

  watch(navigation.schemaOpen, (open) => {
    if (open) checksOpen.value = false;
  });

  function openChecks(): void {
    navigation.closeSchema();
    layout.leftTab.value = 'canvas';
    layout.listCollapsed.value = false;
    checksOpen.value = true;
  }

  function selectCheck(checkId: string): void {
    selectedCheckId.value = checkId;
  }

  function markFindingGroupOpen(groupKey: string, open: boolean): void {
    openFindingGroups.value = new Map(openFindingGroups.value).set(groupKey, open);
  }

  function closeChecks(): void {
    checksOpen.value = false;
  }

  function locateGuardFinding(finding: GuardFinding): void {
    checksOpen.value = false;
    navigation.closeSchema();
    layout.canvasTab.value = 'map';

    if (finding.scope !== undefined && finding.unitId !== undefined) {
      dependencyMap.showDependencyCard({ scope: finding.scope, card: finding.unitId });
    }

    if (finding.cycleIndex !== undefined) {
      navigation.select({ kind: 'dependency', id: formatCycleSelectionId(finding.cycleIndex) });
    } else if (finding.classKey !== undefined) {
      navigation.select({ kind: 'class', id: finding.classKey });
    }
  }

  return { guards, checksOpen, showBoundaryGuards, selectedCheckId, openFindingGroups, openChecks, closeChecks, selectCheck, markFindingGroupOpen, locateGuardFinding };
}

function createReviewState(report: ViewData) {
  const changes = listReviewChanges(report);
  const units = buildReviewUnits(report);
  const place = usePlace(buildPlaceRules(report, units));
  const navigation = useCanvasNavigation(place);
  const unitView = useUnitView(units, place, navigation);
  const entryCatalog = useEntryCatalog(report);
  const layoutPending = ref(false);
  const layout = useLayoutPrefs();
  const schema = useSchemaBrowserState(report, navigation, layout);
  const canvas = useCanvasModel({ report, changes, layoutPending, ...navigation, ...unitView, changesOnly: layout.changesOnly });
  const focus = useAgentFocusCanvas(report, { ...navigation, place }, layout, { catalogPaths: entryCatalog.catalogPaths, mechanism: useMechanismView({ report, mode: navigation.mode, catalog: entryCatalog.catalog, architecturePathKeys: navigation.architecturePathKeys }) });
  const dependencyMap = useDependencyMap(report, place);
  const guardState = useGuardsState(report, navigation, layout, dependencyMap);
  const locator = useCardLocator({ ...navigation, ...dependencyMap, closeChecks: guardState.closeChecks, canvasTab: layout.canvasTab });

  return { report, place, changes, units, ...unitView, ...navigation, ...entryCatalog, ...useFileTree(report, changes), layout, canvas, ...focus, ...dependencyMap, ...guardState, ...locator, ...schema, layoutPending, served: ref(false), serveOnline: ref(true) };
}

export function useReviewState(report: ViewData): ReviewState {
  const state = createReviewState(report);

  usePlaceHistory(state.place);
  provide(REVIEW_STATE, state);

  return state;
}

export function useReviewContext(): ReviewState {
  const state = inject(REVIEW_STATE);

  if (state === undefined) {
    throw new Error('useReviewContext needs useReviewState in an ancestor component');
  }

  return state;
}
