import type * as Raw from './raw/architecture';

export type {
  ArchitectureConfigCoverage, CatalogSectionKind, ClassLineage, DatabaseGroup, DatabaseTable, DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit,
  DependencyUnitKind, ExternalGroup, ExternalGroupKind, FolderNodeData, MapModuleData, MapProjectData, PathHop, PathHopKind, RankedUnit, RouteEnd, RouteEndKind,
  SystemEntrypoint, SystemEntrypointKind, SystemLink, SystemRegion, SystemUse, SystemUseKind,
} from './raw/architecture';

export type SystemClass = Omit<Raw.SystemClass, 'uses'>;

export interface SystemModule extends Omit<Raw.SystemModule, 'classes'> {
  classes: SystemClass[];
}

export interface SystemProject extends Omit<Raw.SystemProject, 'modules'> {
  modules: SystemModule[];
}

export interface SystemMap extends Omit<Raw.SystemMap, 'projects'> {
  projects: SystemProject[];
}

export type ArchitecturePath = Omit<Raw.ArchitecturePath, 'hops'>;

export interface CatalogRouteData extends Omit<Raw.CatalogRouteData, 'paths'> {
  paths: ArchitecturePath[];
}

export interface CatalogEntryData extends Omit<Raw.CatalogEntryData, 'routes'> {
  routes: CatalogRouteData[];
}

export interface ArchitectureView extends Omit<Raw.ArchitectureView, 'map' | 'catalog'> {
  map: SystemMap;
  catalog?: CatalogEntryData[];
}
