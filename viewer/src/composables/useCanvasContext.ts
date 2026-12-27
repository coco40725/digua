import { inject, provide, type ComputedRef, type InjectionKey, type Ref } from 'vue';
import type { CanvasModel, CardModel, RegionBox } from '../view-data/card-model';
import type { Region } from '../view-data/regions';

export interface CanvasContext {
  canvas: ComputedRef<CanvasModel | undefined>;
  cardsById: ComputedRef<ReadonlyMap<string, CardModel>>;
  regionsById: ComputedRef<ReadonlyMap<string, RegionBox>>;
  selectedId: ComputedRef<string | undefined>;
  hoveredId: ComputedRef<string | undefined>;
  clickableRegions: ReadonlySet<Region>;
  pressCard: (cardId: string) => void;
  pressRow: (rowId: string, cardId: string) => void;
  hasDetails: (targetId: string, cardId: string) => boolean;
  pressDetails: (targetId: string, cardId: string) => void;
  pressRegion: (region: Region) => void;
  toggleCard: (cardId: string) => void;
  toggleStructure: (cardId: string) => void;
  applyCardDepth: (key: string, open: boolean) => void;
  markAnchor: (targetId: string) => void;
  flashedId: Ref<string | undefined>;
  tracedIds: ComputedRef<ReadonlySet<string>>;
  traceNumbers: ComputedRef<ReadonlyMap<string, number>>;
  litIds: ComputedRef<ReadonlySet<string>>;
  relationRowIds: ComputedRef<ReadonlySet<string>>;
  markHoveredRow: (rowId: string | undefined) => void;
}

const CANVAS_CONTEXT: InjectionKey<CanvasContext> = Symbol('canvas-context');

export function provideCanvasContext(context: CanvasContext): void {
  provide(CANVAS_CONTEXT, context);
}

export function useCanvasContext(): CanvasContext {
  const context = inject(CANVAS_CONTEXT);

  if (context === undefined) {
    throw new Error('useCanvasContext needs FlowCanvas in an ancestor component');
  }

  return context;
}
