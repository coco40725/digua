import type { SystemMap } from './report-model';
import { describeClassKey } from './type-names';

const CLASS_PREFIX = 'class:';
const LINEAGE_WORDS: Partial<Record<string, string>> = { overrides: 'extends', implements: 'implements' };
const lineageCache = new WeakMap<SystemMap, Map<string, string>>();

function collectParents(map: SystemMap): Map<string, Map<string, Set<string>>> {
  const parents = new Map<string, Map<string, Set<string>>>();

  map.projects.flatMap((project) => project.modules.flatMap((module) => module.classes)).forEach((cls) => {
    (cls.uses ?? []).forEach((use) => {
      const word = LINEAGE_WORDS[use.kind];

      if (word === undefined || !use.target.startsWith(CLASS_PREFIX)) {
        return;
      }

      const child = use.target.slice(CLASS_PREFIX.length);
      const byWord = parents.get(child) ?? new Map<string, Set<string>>();

      byWord.set(word, (byWord.get(word) ?? new Set()).add(describeClassKey(cls.key)));
      parents.set(child, byWord);
    });
  });

  return parents;
}

export function mapClassLineage(map: SystemMap | undefined): ReadonlyMap<string, string> {
  if (map === undefined) {
    return new Map();
  }

  const cached = lineageCache.get(map);

  if (cached) {
    return cached;
  }

  const lineage = new Map([...collectParents(map)].map(([child, byWord]) => [child, ['extends', 'implements'].flatMap((word) => (byWord.has(word) ? [`${word} ${[...(byWord.get(word) ?? [])].join(', ')}`] : [])).join(' · ')] as const));

  lineageCache.set(map, lineage);

  return lineage;
}
