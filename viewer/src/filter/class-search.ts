import type { SystemClass } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { listMapProjects } from '../view-data/map-projects';
import { isSearchMatch } from './search-match';

export interface ClassHit {
  id: string;
  name: string;
  project: string;
  path: string;
  member?: string;
}

interface RankedHit {
  hit: ClassHit;
  rank: number;
}

const DEFAULT_LIMIT = 20;
const CLASS_PREFIX = 'class:';
const NO_MATCH = -1;

function measureNameRank(name: string, needle: string): number {
  const lower = name.toLowerCase();

  if (lower.startsWith(needle)) return 0;
  if (lower.includes(needle)) return 1;

  return isSearchMatch(name, needle) ? 2 : NO_MATCH;
}

function measureClassRank(cls: SystemClass, needle: string): { rank: number; member?: string } {
  const nameRank = measureNameRank(cls.name, needle);

  if (nameRank !== NO_MATCH) return { rank: nameRank };

  const member = cls.members.find((candidate) => isSearchMatch(candidate, needle));

  if (member !== undefined) return { rank: 3, member };

  return isSearchMatch(cls.path, needle) ? { rank: 4 } : { rank: NO_MATCH };
}

function compareHits(left: RankedHit, right: RankedHit): number {
  return left.rank - right.rank || left.hit.name.length - right.hit.name.length || left.hit.name.localeCompare(right.hit.name);
}

export function findClasses(report: ViewData, query: string, limit = DEFAULT_LIMIT): ClassHit[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return [];
  }

  const ranked = listMapProjects(report).flatMap((project) => project.modules.flatMap((module) => module.classes.map((cls): RankedHit => {
    const { rank, member } = measureClassRank(cls, needle);
    const hit: ClassHit = { id: `${CLASS_PREFIX}${cls.key}`, name: cls.name, project: project.name, path: cls.path };

    return { hit: member === undefined ? hit : { ...hit, member }, rank };
  })));

  return ranked
    .filter((entry) => entry.rank !== NO_MATCH)
    .sort(compareHits)
    .slice(0, limit)
    .map((entry) => entry.hit);
}
