import { findClass } from '../view-data/lookups';
import type { FolderNodeData, MapProjectData, SystemClass, SystemProject } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';

export interface FolderNode {
  key: string;
  label: string;
  path: string;
  classes: SystemClass[];
  folders: FolderNode[];
  fileCount: number;
}

export interface MapProject extends SystemProject {
  root: FolderNode;
}

const projectCache = new WeakMap<ViewData, MapProject[]>();

function listClasses(report: ViewData, keys: readonly string[]): SystemClass[] {
  return keys.flatMap((key) => findClass(report, key) ?? []);
}

function toFolderNode(report: ViewData, folder: FolderNodeData): FolderNode {
  return {
    key: folder.key,
    label: folder.label,
    path: folder.path,
    classes: listClasses(report, folder.classes),
    folders: folder.folders.map((child) => toFolderNode(report, child)),
    fileCount: folder.file_count,
  };
}

function toMapProject(report: ViewData, project: MapProjectData): MapProject {
  return {
    name: project.name,
    path: project.path,
    region: project.region,
    modules: project.modules.map((module) => ({ name: module.name, classes: listClasses(report, module.classes) })),
    root: toFolderNode(report, project.root),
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
