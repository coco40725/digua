import type { MapProjectData, SystemProject } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';

export function createViewData(fields: Record<string, unknown>): ViewData {
  return {
    version: 1, base: 'base', head: 'head',
    coverage: { projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [] },
    nodes: [], edges: [], cards: [], changes: [], tables: [], review: { changes: [], units: [] },
    ...fields,
  } as unknown as ViewData;
}

export function createFlatGroups(projects: readonly SystemProject[]): MapProjectData[] {
  return projects.map((project) => ({
    name: project.name, path: project.path, region: project.region,
    modules: project.modules.map((module) => ({ name: module.name, classes: module.classes.map((cls) => cls.key) })),
  }));
}
