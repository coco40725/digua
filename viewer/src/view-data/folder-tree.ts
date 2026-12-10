import type { ViewData } from './view-data';
import { listMapProjects } from './map-projects';

const projectCache = new WeakMap<ViewData, Map<string, string>>();

export function mapClassProjects(report: ViewData): Map<string, string> {
  const cached = projectCache.get(report) ?? new Map(listMapProjects(report).flatMap((project) =>
    project.modules.flatMap((module) => module.classes.map((cls) => [cls.key, project.name] as const))));

  projectCache.set(report, cached);

  return cached;
}
