import type { PathHop } from './architecture';
import type { CollapseCardData, TouchedPathKind, ViewEdge } from './view-data';

export interface RawImpactPath {
  key: string;
  changeKey: string;
  symbolIds: string[];
  names: string[];
  label: string;
  hops?: PathHop[];
  writesEnd?: boolean;
  routeKind?: TouchedPathKind;
  edges?: ViewEdge[];
  changeKeys?: string[];
  cardDepths?: Readonly<Record<string, number>>;
  anchorCards?: readonly string[];
  collapseCards?: readonly CollapseCardData[];
  isUnfinished?: boolean;
}

export type ImpactPath = Omit<RawImpactPath, 'hops' | 'edges' | 'collapseCards'>;
