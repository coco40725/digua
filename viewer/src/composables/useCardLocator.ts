import { computed, type Ref } from 'vue';
import type { CanvasTab } from '../filter/canvas-tabs';
import type { DependencySpot } from '../filter/dependency-spot';
import type { ReportMode } from './useCanvasNavigation';

export interface CardLocatorSources {
  mode: Ref<ReportMode>;
  showReviewCard: (cardId: string) => void;
  selectOnlyStart: (cardId: string) => void;
  openSchema: (table?: string) => void;
  closeSchema: () => void;
  closeChecks: () => void;
  canvasTab: Ref<CanvasTab>;
  findCardSpot: (targetId: string) => DependencySpot | undefined;
  showDependencyCard: (spot: Extract<DependencySpot, { card: string }>) => void;
}

export function useCardLocator(sources: CardLocatorSources) {
  const isArchitecture = computed(() => sources.mode.value === 'architecture');

  function isLocatable(targetId: string): boolean {
    return !isArchitecture.value || sources.findCardSpot(targetId) !== undefined;
  }

  function locateCanvasCard(targetId: string): boolean {
    if (!isArchitecture.value) {
      sources.showReviewCard(targetId);

      return true;
    }

    const spot = sources.findCardSpot(targetId);

    if (spot === undefined) {
      return false;
    }

    if ('table' in spot) {
      sources.openSchema(spot.table);
    } else {
      sources.closeSchema();
      sources.closeChecks();
      sources.canvasTab.value = 'map';
      sources.showDependencyCard(spot);
    }

    return true;
  }

  function focusCanvasCard(cardId: string): void {
    sources.selectOnlyStart(cardId);
    locateCanvasCard(cardId);
  }

  return { isLocatable, locateCanvasCard, focusCanvasCard };
}
