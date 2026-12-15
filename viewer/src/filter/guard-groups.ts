import { translate } from '../i18n/translate';
import type { GuardSource } from '../view-data/architecture';
import type { ComplexitySheet } from './complexity-sheet';

export interface GuardSourceGroup {
  id: string;
  title: string;
  subtitle: string;
  governedUnits: string[];
  sources: GuardSource[];
  complexitySheets?: ComplexitySheet[];
  missingHint?: string;
}

export function countSourceRules(sources: readonly GuardSource[]): number {
  return sources.reduce((sum, source) => sum + (source.rules?.length ?? 0), 0);
}

function describeSourceTopic(source: GuardSource): { id: string; title: string } {
  const byTool: Record<string, { id: string; title: string }> = {
    'dependency-cruiser': { id: 'depcruise', title: translate('guards.topics.depcruise') },
    NetArchTest: { id: 'net-arch-test', title: translate('guards.topics.netArchTest') },
    ArchUnitNET: { id: 'arch-unit', title: translate('guards.topics.archUnit') },
    'xtask-module-layers': { id: 'xtask-layers', title: translate('guards.topics.xtaskLayers') },
    'roslyn-analyzer': { id: 'roslyn', title: translate('guards.topics.roslynAnalyzer') },
  };

  if (source.tool === 'eslint') {
    return source.kind === 'dependency_boundary'
      ? { id: 'eslint-boundaries', title: translate('guards.topics.eslintBoundaries') }
      : { id: 'eslint-framework', title: translate('guards.topics.eslintFramework') };
  }

  return byTool[source.tool] ?? { id: 'arch-tests', title: translate('guards.topics.archTests') };
}

export function groupGuardSources(sources: readonly GuardSource[]): GuardSourceGroup[] {
  const buckets = new Map<string, { title: string; sources: GuardSource[]; governed: Set<string> }>();

  for (const source of sources) {
    const topic = describeSourceTopic(source);
    const bucket = buckets.get(topic.id) ?? { title: topic.title, sources: [], governed: new Set<string>() };

    bucket.sources.push(source);
    (source.governed_units ?? []).forEach((unit) => bucket.governed.add(unit));
    buckets.set(topic.id, bucket);
  }

  return [...buckets.entries()].map(([id, bucket]): GuardSourceGroup => {
    const ruleCount = countSourceRules(bucket.sources);
    const subtitle = ruleCount > 0
      ? translate('guards.topics.groupMeta', { files: bucket.sources.length, rules: ruleCount })
      : translate('guards.topics.groupFilesOnly', { files: bucket.sources.length });

    return { id, title: bucket.title, subtitle, governedUnits: [...bucket.governed].slice(0, 12), sources: bucket.sources };
  });
}
