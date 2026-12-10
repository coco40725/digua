import type { ArchitectureView } from './architecture';
import type * as Raw from './raw/view-data';

export { VIEW_DATA_VERSION } from './raw/view-data';
export type {
  CardKind, ChangeKind, ChangeTrace, Coverage, Entrypoint, EntrypointPath, FeatureCoverage, FeatureDirection, FeatureMember, FeatureSeed, NodeLayer, NodeSql,
  ProjectEntry, ReviewChangeData, ReviewChangeKind, ReviewUnitKind, SourceLocation, TableImpact, TouchedPathKind, ViewCard, ViewEdge, ViewEdgeKind, ViewKind,
  ViewNode, ViewRegion,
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

export type FeaturePathData = Omit<Raw.FeaturePathData, 'edges'>;

export interface FeatureView extends Omit<Raw.FeatureView, 'paths'> {
  paths: FeaturePathData[];
}

export interface ViewData extends Omit<Raw.ViewData, 'edges' | 'review' | 'architecture' | 'feature'> {
  review: ReviewView;
  architecture?: ArchitectureView;
  feature?: FeatureView;
}
