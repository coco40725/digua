export type NodeLayer = 'page' | 'frontend' | 'request' | 'backend-entry' | 'backend' | 'table';
export type ChangeKind = 'added' | 'removed' | 'body';
export type GraphEdgeKind = 'calls' | 'implements' | 'overrides' | 'renders' | 'requests' | 'reads' | 'writes';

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
}

export interface ChangeTrace {
  id: string;
  name: string;
  change: ChangeKind;
  entrypoints: EntrypointPath[];
  tables: TableImpact[];
  nodes: string[];
}

export interface ImpactReport {
  base: string;
  head: string;
  projects: { path: string; status: string }[];
  changes: ChangeTrace[];
  unresolved_count: number;
  request_target_count: number;
  unmatched_request_targets: string[];
  graph: { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean };
}
