import { computed, inject, provide, ref, watch, type InjectionKey } from 'vue';
import { collectAffectedCards } from '../lib/affected-cards';
import { listDefaultFolders } from '../lib/folder-tree';
import type { ImpactReport } from '../lib/report-model';
import { mergeSignatureChanges } from '../lib/review-changes';
import { buildReviewUnits } from '../lib/review-units';
import { buildSchemaCanvas } from '../lib/schema-canvas';
import { useCanvasModel } from './useCanvasModel';
import { useCanvasNavigation } from './useCanvasNavigation';
import { useEntryCatalog } from './useEntryCatalog';
import { useFileTree } from './useFileTree';
import { useLayoutPrefs } from './useLayoutPrefs';
import { usePathChoice } from './usePathChoice';
import { useUnitSelection } from './useUnitSelection';

export type ReviewState = ReturnType<typeof createReviewState>;

const REVIEW_STATE: InjectionKey<ReviewState> = Symbol('review-state');

function createReviewState(report: ImpactReport) {
  const changes = mergeSignatureChanges(report);
  const units = buildReviewUnits(report, changes);
  const unitSelection = useUnitSelection(units);
  const pathChoice = usePathChoice();
  const navigation = useCanvasNavigation();
  const entryCatalog = useEntryCatalog(report, units);
  const enabledPaths = computed(() => unitSelection.selectedUnit.value?.paths.filter((path) => !pathChoice.disabledPathKeys.value.has(path.key)) ?? []);
  const schemaCanvas = computed(() => (navigation.schemaOpen.value ? buildSchemaCanvas(report, navigation.schemaFocus.value) : undefined));
  navigation.applyModules(listDefaultFolders(report, collectAffectedCards(report, changes).reached));

  const layoutPending = ref(false);
  const canvas = useCanvasModel({ report, changes, layoutPending, ...navigation, ...unitSelection, enabledPaths, focusedPathKey: pathChoice.focusedPathKey, catalogPaths: entryCatalog.catalogPaths });

  function selectUnit(key: string | undefined): void {
    unitSelection.selectedKey.value = key;
    navigation.select(undefined);
    pathChoice.selectAllPaths();
  }

  watch(unitSelection.unitKind, (kind) => selectUnit(units[kind].find((unit) => !unit.isTest)?.key ?? units[kind][0]?.key), { immediate: true });

  return { report, changes, units, ...unitSelection, ...pathChoice, ...navigation, ...entryCatalog, ...useFileTree(report, changes), layout: useLayoutPrefs(), enabledPaths, canvas, schemaCanvas, layoutPending, selectUnit };
}

export function useReviewState(report: ImpactReport): ReviewState {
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
