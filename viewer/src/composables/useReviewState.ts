import { computed, inject, provide, ref, watch, type ComputedRef, type InjectionKey } from 'vue';
import type { ImpactPath } from '../view-data/review-units';
import type { ViewData } from '../view-data/view-data';
import { listReviewChanges } from '../view-data/review-changes';
import { buildReviewUnits } from '../view-data/review-units';
import { buildSchemaCanvas } from '../layout/schema-canvas';
import { useCanvasModel } from './useCanvasModel';
import { useFocusCanvas } from './useFocusCanvas';
import { useAgentRestriction } from './useAgentRestriction';
import { useCanvasNavigation } from './useCanvasNavigation';
import { useDependencyMap } from './useDependencyMap';
import { useEntryCatalog } from './useEntryCatalog';
import { useFileTree } from './useFileTree';
import { useLayoutPrefs } from './useLayoutPrefs';
import { useNotes } from './useNotes';
import { usePathChoice } from './usePathChoice';
import { useUnitSelection } from './useUnitSelection';

export type ReviewState = ReturnType<typeof createReviewState>;

const REVIEW_STATE: InjectionKey<ReviewState> = Symbol('review-state');

function useAgentFocusCanvas(report: ViewData, navigation: ReturnType<typeof useCanvasNavigation>, layout: ReturnType<typeof useLayoutPrefs>, catalogPaths: ComputedRef<ImpactPath[]>) {
  const agent = useAgentRestriction({ ...navigation, canvasTab: layout.canvasTab });
  const focus = useFocusCanvas({ report, mode: navigation.mode, traceStarts: navigation.traceStarts, expandedCards: agent.focusExpandedCards, catalogPaths, architecturePathKeys: navigation.architecturePathKeys, shown: agent.agentShown });

  return { ...agent, ...focus };
}

function createReviewState(report: ViewData) {
  const changes = listReviewChanges(report);
  const units = buildReviewUnits(report);
  const unitSelection = useUnitSelection(units);
  const pathChoice = usePathChoice();
  const navigation = useCanvasNavigation(report.base === report.head ? 'architecture' : 'review');
  const entryCatalog = useEntryCatalog(report);
  const enabledPaths = computed(() => unitSelection.selectedUnit.value?.paths.filter((path) => !pathChoice.disabledPathKeys.value.has(path.key)) ?? []);
  const schemaCanvas = computed(() => (navigation.schemaOpen.value ? buildSchemaCanvas(report, navigation.schemaFocus.value) : undefined));

  const layoutPending = ref(false);
  const layout = useLayoutPrefs();
  const canvas = useCanvasModel({ report, changes, layoutPending, ...navigation, ...unitSelection, enabledPaths, catalogPaths: entryCatalog.catalogPaths, changesOnly: layout.changesOnly });
  const focus = useAgentFocusCanvas(report, navigation, layout, entryCatalog.catalogPaths);

  function selectUnit(key: string | undefined): void {
    unitSelection.selectedKey.value = key;
    navigation.select(undefined);
    pathChoice.selectFirstPath([...units.page, ...units.api].find((unit) => unit.key === key)?.paths ?? []);
  }

  watch(unitSelection.unitKind, (kind) => selectUnit(units[kind].find((unit) => !unit.isTest)?.key ?? units[kind][0]?.key), { immediate: true });

  return { report, changes, units, ...unitSelection, ...pathChoice, ...navigation, ...entryCatalog, ...useFileTree(report, changes), layout, enabledPaths, canvas, ...focus, ...useDependencyMap(report), schemaCanvas, layoutPending, selectUnit, ...useNotes(report) };
}

export function useReviewState(report: ViewData): ReviewState {
  const state = createReviewState(report);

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
