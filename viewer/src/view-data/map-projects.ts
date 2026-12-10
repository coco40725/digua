import { findClass } from './lookups';
import type { MapProjectData, SystemClass, SystemProject } from './architecture';
import type { ViewData } from './view-data';

export type MapProject = SystemProject;

const projectCache = new WeakMap<ViewData, MapProject[]>();

function listClasses(report: ViewData, keys: readonly string[]): SystemClass[] {
  return keys.flatMap((key) => findClass(report, key) ?? []);
}

function toMapProject(report: ViewData, project: MapProjectData): MapProject {
  return {
    name: project.name,
    path: project.path,
    region: project.region,
    modules: project.modules.map((module) => ({ name: module.name, classes: listClasses(report, module.classes) })),
  };
}

export function listMapProjects(report: ViewData): MapProject[] {
  const known = projectCache.get(report);

  if (known !== undefined) {
    return known;
  }

  const projects = (report.architecture?.groups ?? []).map((project) => toMapProject(report, project));

  projectCache.set(report, projects);

  return projects;
}
