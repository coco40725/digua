import type { ClassLineage } from './architecture';
import type { ViewData } from './view-data';
import { mapClassImplementations } from './class-implementations';
import { describeClassKey } from './type-names';

const LINEAGE_WORDS = ['extends', 'implements'] as const;
const lineageCache = new WeakMap<ViewData, Map<string, string>>();

function describeLineage(lineage: ClassLineage): string {
  return LINEAGE_WORDS.flatMap((word) => {
    const names = [...new Set((lineage[word] ?? []).map(describeClassKey))];

    return names.length > 0 ? [`${word} ${names.join(', ')}`] : [];
  }).join(' · ');
}

export function mapClassLineage(report: ViewData): ReadonlyMap<string, string> {
  const cached = lineageCache.get(report);

  if (cached) {
    return cached;
  }

  const lineage = new Map(Object.entries(report.architecture?.lineage ?? {}).map(([child, parents]) => [child, describeLineage(parents)] as const));

  mapClassImplementations(report).lineByClass.forEach((line, key) => lineage.set(key, line));

  lineageCache.set(report, lineage);

  return lineage;
}
