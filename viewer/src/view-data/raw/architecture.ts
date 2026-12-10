import type { ReviewChangeKind } from '../change-kinds';

export type SystemRegion = 'frontend' | 'backend';
export type SystemUseKind = 'reads' | 'writes' | 'maps' | 'calls' | 'references' | 'requests' | 'implements' | 'overrides';
export type SystemEntrypointKind = 'page' | 'http' | 'grpc' | 'graphql' | 'job' | 'main';
export type CatalogSectionKind = 'page' | 'api' | 'job';
export type RouteEndKind = 'write' | 'read' | 'service';
export type PathHopKind = 'entry' | SystemUseKind;

export interface SystemUse {
  target: string;
  kind: SystemUseKind;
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
  region: SystemRegion;
  modules: SystemModule[];
}

export interface SystemLink {
  from: string;
  to: string;
  kind: SystemUseKind;
  count: number;
}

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

export interface FolderNodeData {
  key: string;
  label: string;
  path: string;
  classes: string[];
  folders: FolderNodeData[];
  file_count: number;
}

export interface MapModuleData {
  name: string;
  classes: string[];
}

export interface MapProjectData {
  name: string;
  path: string;
  region: SystemRegion;
  modules: MapModuleData[];
  root: FolderNodeData;
}

export interface DatabaseTable {
  name: string;
  operations: string[];
}

export interface DatabaseGroup {
  kind: string;
  tables: DatabaseTable[];
}

export interface ArchitectureView {
  map: SystemMap;
  lineage?: Record<string, ClassLineage>;
  catalog?: CatalogEntryData[];
  groups?: MapProjectData[];
  frontend_services?: string[];
  databases?: DatabaseGroup[];
  member_changes?: Record<string, Record<string, ReviewChangeKind>>;
}
