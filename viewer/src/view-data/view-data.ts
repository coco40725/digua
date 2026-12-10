import type { ArchitectureView } from './architecture';
import type * as Raw from './raw/view-data';

export { VIEW_DATA_VERSION } from './raw/view-data';
export type {
  CardKind, ChangeKind, ChangeTrace, Coverage, Entrypoint, EntrypointPath, NodeLayer, NodeSql, ProjectEntry, ReviewChangeData, ReviewChangeKind, ReviewUnitKind,
  SourceLocation, TableImpact, TouchedPathKind, ViewCard, ViewEdge, ViewEdgeKind, ViewNode, ViewRegion,
} from './raw/view-data';

export type CollapseCardData = Omit<Raw.CollapseCardData, 'parents' | 'children'>;

export interface ReviewPathData extends Omit<Raw.ReviewPathData, 'edges' | 'collapse_cards'> {
  collapse_cards: CollapseCardData[];
}

export interface ReviewUnitData extends Omit<Raw.ReviewUnitData, 'paths'> {
  paths: ReviewPathData[];
}

export interface ReviewView extends Omit<Raw.ReviewView, 'units'> {
  units: ReviewUnitData[];
}

export interface ViewData extends Omit<Raw.ViewData, 'edges' | 'review' | 'architecture'> {
  review: ReviewView;
  architecture?: ArchitectureView;
}
