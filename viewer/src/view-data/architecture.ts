import type * as Raw from './raw/architecture';

export type {
   BoundaryConfigSummary, BoundaryRuleSummary, BreakEdge, CatalogSectionKind, ClassKind, ClassLineage, ComplexityRule, CycleBreak, DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit,
   ExternalGroup, GuardSource, MapProjectData, PathHop, RouteEnd, RouteEndKind,
   SystemUse, SystemUseKind, TestCoverage, TestReference, UnusedImportRule,
} from './raw/architecture';

export type SystemClass = Omit<Raw.SystemClass, 'uses'>;

interface SystemModule extends Omit<Raw.SystemModule, 'classes'> {
  classes: SystemClass[];
}

export interface SystemProject extends Omit<Raw.SystemProject, 'modules'> {
  modules: SystemModule[];
}

interface SystemMap extends Omit<Raw.SystemMap, 'projects'> {
  projects: SystemProject[];
}

type ArchitecturePath = Omit<Raw.ArchitecturePath, 'hops'>;

interface CatalogRouteData extends Omit<Raw.CatalogRouteData, 'paths'> {
  paths: ArchitecturePath[];
}

export interface CatalogEntryData extends Omit<Raw.CatalogEntryData, 'routes'> {
  routes: CatalogRouteData[];
}

export interface ArchitectureView extends Omit<Raw.ArchitectureView, 'map' | 'catalog'> {
  map: SystemMap;
  catalog?: CatalogEntryData[];
}
