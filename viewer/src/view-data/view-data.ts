import type { ArchitectureView } from './architecture';
import type * as Raw from './raw/view-data';

export { VIEW_DATA_VERSION } from './raw/view-data';
export type {
  CardKind,     EntrypointPath,     ReviewChangeKind, 
  SourceLocation, TableImpact, TestCase, TestLevel, TestTag, TouchedPathKind, ViewCard, ViewEdge,  ViewNode, ViewRegion,
} from './raw/view-data';

type CollapseCardData = Omit<Raw.CollapseCardData, 'parents' | 'children'>;

interface ReviewPathData extends Omit<Raw.ReviewPathData, 'edges' | 'collapse_cards'> {
  collapse_cards: CollapseCardData[];
}

interface ReviewUnitData extends Omit<Raw.ReviewUnitData, 'paths'> {
  paths: ReviewPathData[];
}

interface ReviewView extends Omit<Raw.ReviewView, 'units'> {
  units: ReviewUnitData[];
}

export interface ViewData extends Omit<Raw.ViewData, 'edges' | 'review' | 'architecture'> {
  review: ReviewView;
  architecture?: ArchitectureView;
}
