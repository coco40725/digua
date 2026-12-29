export interface SourceLocation {
  path: string;
  start_line: number;
  end_line: number;
}

export interface Evidence {
  path: string;
  line: number;
  touch_lines?: number[];
}

export type SymbolKind = 'function' | 'component' | 'method' | 'constructor' | 'accessor' | 'operation';

export interface SymbolEntry {
  id: string;
  kind: SymbolKind;
  name: string;
  location: SourceLocation;
  body_hash: string;
  entrypoint?: { kind: 'page'; route: string };
  doc?: SymbolDoc;
}

export interface DocParam {
  name: string;
  type: string;
  description?: string;
}

export interface SymbolDoc {
  summary?: string;
  signature?: string;
  params?: DocParam[];
  returns?: { type: string; description?: string };
}

export type ExternalCallKind = 'http' | 'grpc' | 'storage' | 'cache' | 'queue';

export interface ExternalCall {
  from: string;
  service: string;
  kind: ExternalCallKind;
  target: string;
  heuristic: boolean;
  location?: SourceLocation;
}

export interface EdgeEntry {
  from: string;
  to: string;
  kind: 'calls' | 'references' | 'renders' | 'implements';
  resolution: 'exact' | 'delegate' | 'structural';
  evidence?: Evidence;
}

export interface UnresolvedEntry {
  from: string;
  reason: 'unresolved-symbol' | 'dynamic';
  detail?: string;
  evidence?: Evidence;
}

export type GraphqlOperation = 'query' | 'mutation' | 'subscription';

export type OutboundRequest =
  | { from: string; protocol: 'graphql'; operation: GraphqlOperation; root_fields: string[]; nested_fields?: string[]; speculative?: true; evidence?: Evidence; via?: string }
  | { from: string; protocol: 'http'; method: string; path: string; speculative?: true; evidence?: Evidence; via?: string };

export interface BoundaryCheckEntry {
  from: string;
  to: string;
  violation?: true;
}

export interface BoundaryRuleEntry {
  name: string;
  comment?: string;
  checks: BoundaryCheckEntry[];
}

export interface BoundaryConfigEntry {
  tool: 'dependency-cruiser';
  path: string;
  status: 'read' | 'unreadable';
  reason?: string;
  rules: BoundaryRuleEntry[];
  skipped_rules?: string[];
}

export type ChannelKind = 'storage' | 'connectivity' | 'lifecycle' | 'event' | 'timer' | 'background';

export type ChannelOperation = 'read' | 'write' | 'remove' | 'scan' | 'listen' | 'check' | 'emit' | 'open' | 'schedule' | 'register';

export type ChannelKeySource = 'literal' | 'template' | 'constant' | 'key-function' | 'parameter' | 'dynamic' | 'library';

export interface ChannelTouch {
  from: string;
  kind: ChannelKind;
  op: ChannelOperation;
  api: string;
  channel: string;
  key_source: ChannelKeySource;
  key_function?: string;
  via?: string;
  handlers?: string[];
  evidence?: Evidence;
}

export interface TestCaseEntry {
  id: string;
  groups: string[];
  name: string;
  tags: { name: string; value: string }[];
  level: 'unit' | 'integration' | 'e2e' | 'unknown';
  proof?: { steps: string[]; target: string };
  skipped?: string;
  location: SourceLocation;
}

export interface ProjectEntry {
  path: string;
  status: 'analyzed' | 'skipped';
  reason?: string;
}

export interface ExtractorRequest {
  protocol_version: number;
  repository_root: string;
  revision: string;
}

export interface SnapshotDocument {
  schema_version: 1;
  revision: string;
  extractor: { id: string; version: string };
  projects: ProjectEntry[];
  symbols: SymbolEntry[];
  edges: EdgeEntry[];
  db_access: [];
  unresolved: UnresolvedEntry[];
  outbound_requests: OutboundRequest[];
  external_calls: ExternalCall[];
  boundary_configs?: BoundaryConfigEntry[];
  channel_touches?: ChannelTouch[];
  test_cases?: TestCaseEntry[];
}
