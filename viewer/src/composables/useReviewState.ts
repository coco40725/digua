import { computed, inject, provide, ref, watch, type ComputedRef, type InjectionKey } from 'vue';
import type { ImpactPath, ReviewUnits } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import { listReviewChanges } from '../view-data/review-changes';
import { buildReviewUnits } from '../view-data/review-units';
import { buildSchemaCanvas } from '../layout/schema-canvas';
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
import { useNotes } from './useNotes';
import { usePathChoice } from './usePathChoice';
import { usePlace, type PlaceStore } from './usePlace';
import { usePlaceHistory } from './usePlaceHistory';
import { useUnitSelection } from './useUnitSelection';

export type ReviewState = ReturnType<typeof createReviewState>;

const REVIEW_STATE: InjectionKey<ReviewState> = Symbol('review-state');

function useAgentFocusCanvas(report: ViewData, navigation: ReturnType<typeof useCanvasNavigation> & { place: PlaceStore }, layout: ReturnType<typeof useLayoutPrefs>, catalogPaths: ComputedRef<ImpactPath[]>) {
  const agent = useAgentRestriction({ ...navigation, canvasTab: layout.canvasTab });
  const focus = useFocusCanvas({ report, mode: navigation.mode, traceStarts: navigation.traceStarts, expandedCards: agent.focusExpandedCards, catalogPaths, architecturePathKeys: navigation.architecturePathKeys, shown: agent.agentShown });

  return { ...agent, ...focus };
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

function createReviewState(report: ViewData) {
  const changes = listReviewChanges(report);
  const units = buildReviewUnits(report);
  const place = usePlace(buildPlaceRules(report, units));
  const navigation = useCanvasNavigation(place);
  const unitView = useUnitView(units, place, navigation);
  const entryCatalog = useEntryCatalog(report);
  const schemaCanvas = computed(() => (navigation.schemaOpen.value ? buildSchemaCanvas(report, navigation.schemaFocus.value) : undefined));
  const layoutPending = ref(false);
  const layout = useLayoutPrefs();
  const canvas = useCanvasModel({ report, changes, layoutPending, ...navigation, ...unitView, changesOnly: layout.changesOnly });
  const focus = useAgentFocusCanvas(report, { ...navigation, place }, layout, entryCatalog.catalogPaths);
  const dependencyMap = useDependencyMap(report, place);
  const locator = useCardLocator({ ...navigation, ...dependencyMap });

  return { report, place, changes, units, ...unitView, ...navigation, ...entryCatalog, ...useFileTree(report, changes), layout, canvas, ...focus, ...dependencyMap, ...locator, schemaCanvas, layoutPending, ...useNotes(report) };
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
