export type NodeLayer = 'page' | 'frontend' | 'request' | 'backend-entry' | 'backend' | 'table';
export type ChangeKind = 'added' | 'removed' | 'body';
export type GraphEdgeKind = 'calls' | 'references' | 'implements' | 'overrides' | 'renders' | 'requests' | 'reads' | 'writes' | 'maps';

export interface Entrypoint {
  kind: string;
  route: string;
}

export interface SourceLocation {
  path: string;
  start_line: number;
  end_line: number;
}

export interface GraphNode {
  id: string;
  name: string;
  layer: NodeLayer;
  kind?: string;
  location?: SourceLocation;
  entrypoint?: Entrypoint;
  change?: ChangeKind;
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: GraphEdgeKind;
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

export interface ApiPath {
  request_id: string;
  route: string;
  entry_ids: string[];
  frontend_edges: GraphEdge[];
}

export interface PageRoute {
  page_id: string;
  route: string;
  api_paths: ApiPath[];
}

export interface BackendTree {
  entry_id: string;
  edges: GraphEdge[];
  tables: TableImpact[];
  truncated: boolean;
}

export type TouchedPathKind = 'api' | 'screen' | 'entry';

export interface TouchedPath {
  kind: TouchedPathKind;
  page_id?: string;
  entry_ids?: string[];
  route: string;
  change_ids: string[];
  frontend_edges: GraphEdge[];
  backend_edges?: GraphEdge[];
  from_base: boolean;
}

export interface ImpactReport extends ReportExtensions {
  base: string;
  head: string;
  projects: { path: string; status: string; reason?: string }[];
  changes: ChangeTrace[];
  unreached?: string[];
  tables?: TableImpact[];
  unresolved_count: number;
  request_target_count: number;
  unmatched_request_targets: string[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean };
  page_routes?: PageRoute[];
  backend_trees?: BackendTree[];
  touched_paths?: TouchedPath[];
}

export type SchemaSourceKind = 'dump' | 'migration' | 'ef-core';

export interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  primary_key?: boolean;
}

export interface SchemaIndex {
  name: string;
  columns: string[];
  unique: boolean;
}

export interface SchemaForeignKey {
  columns: string[];
  table: string;
  references: string[];
}

export interface SchemaTable {
  name: string;
  source: SchemaSourceKind;
  source_path: string;
  columns: SchemaColumn[];
  indexes: SchemaIndex[];
  foreign_keys: SchemaForeignKey[];
}

export interface ColumnAccess {
  from: string;
  table: string;
  operation: string;
  columns: string[];
  sql: string;
}

export type ExternalKind = 'http' | 'grpc' | 'storage' | 'cache' | 'queue' | 'search';

export interface ExternalCall {
  from: string;
  service: string;
  kind: ExternalKind;
  target: string;
  heuristic: boolean;
}

export interface SystemUse {
  target: string;
  kind: 'reads' | 'writes' | 'maps' | 'calls' | 'references' | 'requests';
  member?: string;
  target_member?: string;
}

export interface SystemClass {
  key: string;
  name: string;
  path: string;
  members: string[];
  uses?: SystemUse[];
  member_signatures?: Record<string, string>;
  member_summaries?: Record<string, string>;
}

export interface SystemModule {
  name: string;
  classes: SystemClass[];
}

export interface SystemProject {
  name: string;
  path: string;
  region: 'frontend' | 'backend';
  modules: SystemModule[];
}

export interface SystemLink {
  from: string;
  to: string;
  kind: 'requests' | 'reads' | 'writes' | 'maps' | 'calls' | 'references' | 'implements' | 'overrides';
  count: number;
}

export type SystemEntrypointKind = 'page' | 'http' | 'grpc' | 'graphql' | 'job' | 'main';

export interface SystemEntrypoint {
  id: string;
  kind: SystemEntrypointKind;
  label: string;
  class: string;
  member: string;
  renders?: { class: string; member: string }[];
}

export interface SystemMap {
  projects: SystemProject[];
  links: SystemLink[];
  entrypoints?: SystemEntrypoint[];
}

export interface DocParam {
  name: string;
  type: string;
  description: string;
}

export interface SymbolDoc {
  summary?: string;
  signature?: string;
  params?: DocParam[];
  returns?: { type: string; description: string };
}

export type DatabaseKind = 'mysql' | 'postgresql' | 'sql-server' | 'sqlite' | 'oracle';

export interface ReportExtensions {
  docs?: Record<string, SymbolDoc>;
  schema?: SchemaTable[];
  database_kinds?: DatabaseKind[];
  table_databases?: Record<string, DatabaseKind>;
  column_access?: ColumnAccess[];
  external_calls?: ExternalCall[];
  diffs?: Record<string, string>;
  change_reach?: Record<string, string[]>;
  source_url?: string;
  system_map?: SystemMap;
}
