import type { ReviewChangeKind } from '../change-kinds';

type SystemRegion = 'frontend' | 'backend';
export type SystemUseKind = 'reads' | 'writes' | 'maps' | 'calls' | 'references' | 'requests' | 'implements' | 'overrides' | 'runs';
type SystemEntrypointKind = 'page' | 'http' | 'grpc' | 'graphql' | 'job' | 'main';
export type CatalogSectionKind = 'page' | 'api' | 'job';
export type RouteEndKind = 'write' | 'read' | 'service';

export interface SystemUse {
  target: string;
  kind: SystemUseKind;
  member?: string;
  target_member?: string;
  registration?: { path: string; line: number };
  structural?: true;
}

export interface SystemClass {
  key: string;
  name: string;
  path: string;
  kind?: ClassKind;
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
  region: SystemRegion;
  modules: SystemModule[];
}

export interface SystemEntrypoint {
  id: string;
  kind: SystemEntrypointKind;
  label: string;
  class: string;
  member: string;
  renders?: { class: string; member: string }[];
  registration?: { path: string; line: number };
}

export interface SystemMap {
  projects: SystemProject[];
  entrypoints?: SystemEntrypoint[];
}

export interface ClassLineage {
  extends?: string[];
  implements?: string[];
}

export interface PathHop {
  target: string;
  member?: string;
  name: string;
  kind: string;
}

export interface ArchitecturePath {
  key: string;
  hops: PathHop[];
}

export interface RouteEnd {
  target: string;
  name: string;
  writes: boolean;
  is_table: boolean;
}

export interface CatalogRouteData {
  key: string;
  label: string;
  writes: boolean;
  end_kind?: RouteEndKind;
  ends?: RouteEnd[];
  paths: ArchitecturePath[];
}

export interface CatalogEntryData {
  key: string;
  kind: SystemEntrypointKind;
  label: string;
  section?: CatalogSectionKind;
  is_test: boolean;
  routes: CatalogRouteData[];
}

interface MapModuleData {
  name: string;
  classes: string[];
}

export interface MapProjectData {
  name: string;
  path: string;
  region: SystemRegion;
  modules: MapModuleData[];
}

type DependencyUnitKind = 'project' | 'package' | 'namespace' | 'folder' | 'class';
export type ClassKind = 'class' | 'record' | 'struct' | 'interface' | 'enum' | 'delegate' | 'component' | 'hook' | 'function' | 'operation';
type ExternalGroupKind = 'database' | 'http' | 'service' | 'other';

export interface DependencyUnit {
  id: string;
  name: string;
  kind: DependencyUnitKind;
  region: SystemRegion;
  parent?: string;
  class_count: number;
  kinds?: Partial<Record<ClassKind, number>>;
  nested_cycles?: number;
}

export interface ExternalGroup {
  id: string;
  kind: ExternalGroupKind;
  name: string;
  service_kind?: 'http' | 'grpc' | 'storage' | 'cache' | 'queue' | 'search';
  members: string[];
  count: number;
}

interface RankedUnit {
  id: string;
  rank: number;
  cycle?: number;
  isolated?: boolean;
  order?: number;
}

export interface DependencyEdge {
  from: string;
  to: string;
  count: number;
  kinds: Partial<Record<SystemUseKind, number>>;
  in_cycle?: boolean;
  violation?: boolean;
  rules?: number[];
  violated_rules?: number[];
  upward?: boolean;
}

interface ReferenceSite {
  path: string;
  line: number;
  kind: SystemUseKind;
  from: string;
  to: string;
}

export interface BreakEdge {
  from: string;
  to: string;
  count: number;
  sites?: ReferenceSite[];
}

export interface CycleBreak {
  references: number;
  exact: boolean;
  edges: BreakEdge[];
}

export interface DependencyLevel {
  scope?: string;
  units: RankedUnit[];
  edges: DependencyEdge[];
  cycles?: string[][];
  cycle_breaks?: CycleBreak[];
}

export interface DependencyMap {
  units: DependencyUnit[];
  externals: ExternalGroup[];
  levels: DependencyLevel[];
  service_groups?: Record<string, string>;
  skipped_test_classes?: number;
  skipped_root_files?: number;
  boundary_rules?: BoundaryRuleSummary[];
  boundary_configs?: BoundaryConfigSummary[];
}

export interface BoundaryRuleSummary {
  tool: string;
  config: string;
  name: string;
  comment?: string;
}

export interface BoundaryConfigSummary {
  tool: string;
  path: string;
  status: 'read' | 'unreadable';
  reason?: string;
  skipped_rules?: string[];
}

type GuardSourceKind = 'dependency_boundary' | 'architecture_test' | 'framework_guard';

type ComplexityMetric = 'cyclomatic' | 'cognitive' | 'depth' | 'statements' | 'function_lines' | 'file_lines' | 'params';
type RuleSeverity = 'error' | 'warn' | 'off';

export interface ComplexityRule {
  region: 'frontend' | 'backend';
  tool: string;
  config: string;
  rule: string;
  metric: ComplexityMetric;
  severity: RuleSeverity;
  threshold?: number;
  default_threshold?: boolean;
  files?: string[];
}

export interface UnusedImportRule {
  region: 'frontend' | 'backend';
  tool: string;
  config: string;
  rule: string;
  severity: RuleSeverity;
  preset?: string;
  enforced_in_build?: boolean;
  documentation_file?: boolean;
  files?: string[];
}

export interface GuardSource {
  kind: GuardSourceKind;
  tool: string;
  path: string;
  rules?: string[];
  governed_units?: string[];
}

export interface TestReference {
  key: string;
  name: string;
  path: string;
}

export interface TestCoverage {
  test_class_count: number;
  testable_class_count: number;
  tested_class_count: number;
  tests_by_class?: Record<string, TestReference[]>;
  high_risk_uncovered?: string[];
  orphan_classes?: string[];
}

export interface ArchitectureView {
  map: SystemMap;
  lineage?: Record<string, ClassLineage>;
  catalog?: CatalogEntryData[];
  groups?: MapProjectData[];
  member_changes?: Record<string, Record<string, ReviewChangeKind>>;
  dependencies?: DependencyMap;
  test_coverage?: TestCoverage;
}
