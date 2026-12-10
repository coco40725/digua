import type { ArchitectureConfigCoverage, ArchitectureView } from './architecture';
import type { ColumnAccess, DatabaseKind, ExternalCall, SchemaTable, SymbolDoc } from '../details';
import type { ChangeKind, ReviewChangeKind } from '../change-kinds';

export type { ChangeKind, ReviewChangeKind } from '../change-kinds';

export const VIEW_DATA_VERSION = 1;

export type NodeLayer = 'page' | 'frontend' | 'request' | 'backend-entry' | 'backend' | 'table' | 'external';
export type ViewEdgeKind = 'calls' | 'references' | 'implements' | 'overrides' | 'renders' | 'requests' | 'reads' | 'writes' | 'maps' | 'external';
export type CardKind = 'page' | 'class' | 'interface' | 'file' | 'table' | 'external';
export type ViewRegion = 'frontend' | 'backend' | 'database' | 'external';
export type TouchedPathKind = 'api' | 'screen' | 'entry';
export type ReviewUnitKind = 'page' | 'api';

export interface Entrypoint {
  kind: string;
  route: string;
}

export interface SourceLocation {
  path: string;
  start_line: number;
  end_line: number;
}

export interface NodeSql {
  sql: string;
  via?: string;
}

export interface ViewNode {
  id: string;
  name: string;
  member: string;
  card: string;
  layer: NodeLayer;
  kind?: string;
  location?: SourceLocation;
  entrypoint?: Entrypoint;
  change?: ChangeKind;
  sql?: NodeSql[];
}

export interface ViewEdge {
  id: string;
  from: string;
  to: string;
  kind: ViewEdgeKind;
  off_change?: boolean;
}

export interface ViewCard {
  key: string;
  kind: CardKind;
  title: string;
  region: ViewRegion;
}

export interface ProjectEntry {
  path: string;
  assembly?: string;
  status: string;
  reason?: string;
}

export interface Coverage {
  projects: ProjectEntry[];
  unresolved_count: number;
  request_target_count: number;
  unmatched_request_targets: string[];
  unreached: string[];
  architecture_config?: ArchitectureConfigCoverage;
}

export interface EntrypointPath {
  id: string;
  kind: string;
  route: string;
  path: string[];
  names: string[];
}

export interface TableImpact {
  table: string;
  operations: string[];
  heuristic?: boolean;
}

export interface ChangeTrace {
  id: string;
  name: string;
  change: ChangeKind;
  entrypoints: EntrypointPath[];
  tables: TableImpact[];
}

export interface ReviewChangeData {
  key: string;
  symbol_ids: string[];
  name: string;
  kind: ReviewChangeKind;
  location?: SourceLocation;
  entrypoints: EntrypointPath[];
  tables: TableImpact[];
}

export interface ReviewPathData {
  key: string;
  kind: TouchedPathKind;
  label: string;
  change_keys: string[];
  symbol_ids: string[];
  names: string[];
  edges: string[];
  card_depths: Record<string, number>;
  anchor_cards: string[];
  collapse_cards: CollapseCardData[];
}

export interface CollapseCardData {
  card: string;
  parents: string[];
  children: string[];
}

export interface ReviewUnitData {
  key: string;
  kind: ReviewUnitKind;
  title: string;
  entry_kind?: string;
  is_test: boolean;
  change_keys: string[];
  tables: TableImpact[];
  paths: ReviewPathData[];
}

export interface ReviewView {
  changes: ReviewChangeData[];
  units: ReviewUnitData[];
}

export interface ViewData {
  version: number;
  base: string;
  head: string;
  coverage: Coverage;
  nodes: ViewNode[];
  edges: ViewEdge[];
  cards: ViewCard[];
  changes: ChangeTrace[];
  tables: TableImpact[];
  review: ReviewView;
  architecture?: ArchitectureView;
  docs?: Record<string, SymbolDoc>;
  schema?: SchemaTable[];
  database_kinds?: DatabaseKind[];
  table_databases?: Record<string, DatabaseKind>;
  column_access?: ColumnAccess[];
  external_calls?: ExternalCall[];
  diffs?: Record<string, string>;
  source_url?: string;
}
