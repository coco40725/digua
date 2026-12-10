import type { ViewData } from '../view-data/view-data';
import { listMapProjects } from '../view-data/map-projects';

export interface ClassHit {
  id: string;
  name: string;
  project: string;
  path: string;
}

const DEFAULT_LIMIT = 8;
const CLASS_PREFIX = 'class:';

function measureHitRank(name: string, query: string): number {
  return name.toLowerCase().startsWith(query) ? 0 : 1;
}

export function findClasses(report: ViewData, query: string, limit = DEFAULT_LIMIT): ClassHit[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return [];
  }

  const hits = listMapProjects(report).flatMap((project) => project.modules.flatMap((module) => module.classes
    .filter((cls) => cls.name.toLowerCase().includes(needle))
    .map((cls): ClassHit => ({ id: `${CLASS_PREFIX}${cls.key}`, name: cls.name, project: project.name, path: cls.path }))));

  return hits
    .sort((left, right) => measureHitRank(left.name, needle) - measureHitRank(right.name, needle) || left.name.length - right.name.length || left.name.localeCompare(right.name))
    .slice(0, limit);
}
