import { translate, translatePlural } from '../i18n/translate';
import type { BoundaryConfigSummary, BoundaryRuleSummary, DependencyLevel, DependencyUnit, GuardSource } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { countGuardedEdges } from './edge-guards';
import { groupRules, type RuleGroup } from './rule-groups';

type BoundaryRegion = DependencyUnit['region'];

interface BoundaryLineCount {
  region: BoundaryRegion;
  guarded: number;
  unguarded: number;
}

export interface BoundaryRuleSet {
  key: string;
  title: string;
  isFile: boolean;
  ruleCount: number;
  groups: RuleGroup[];
}

export interface BoundaryRules {
  rules: BoundaryRuleSummary[];
  lines: BoundaryLineCount[];
  ruleSets: BoundaryRuleSet[];
  skippedRules: string[];
  unreadSources: GuardSource[];
  unreadableConfigs: BoundaryConfigSummary[];
}

const REGIONS: readonly BoundaryRegion[] = ['frontend', 'backend'];
const PROJECT_REFERENCE = 'ProjectReference';
const PROJECT_FILE = /\.csproj$|(^|\/)Directory\.Build\.props$/;

function countLines(levels: readonly DependencyLevel[], units: readonly DependencyUnit[]): BoundaryLineCount[] {
  const regionsById = new Map(units.map((unit) => [unit.id, unit.region]));
  const edges = levels.flatMap((level) => level.edges);

  return REGIONS.flatMap((region) => {
    const { guarded, total } = countGuardedEdges(edges.filter((edge) => regionsById.get(edge.from) === region));

    return total === 0 ? [] : [{ region, guarded, unguarded: total - guarded }];
  });
}

function buildRuleSet(key: string, title: string, rules: readonly BoundaryRuleSummary[]): BoundaryRuleSet {
  return { key, title, isFile: key !== PROJECT_REFERENCE, ruleCount: rules.length, groups: groupRules(rules.map((rule) => ({ name: rule.name, note: rule.comment }))) };
}

function buildRuleSets(rules: readonly BoundaryRuleSummary[]): BoundaryRuleSet[] {
  const references = rules.filter((rule) => rule.tool === PROJECT_REFERENCE);
  const configs = new Set(rules.filter((rule) => rule.tool !== PROJECT_REFERENCE).map((rule) => rule.config));
  const configSets = [...configs].map((config) => buildRuleSet(config, config, rules.filter((rule) => rule.config === config && rule.tool !== PROJECT_REFERENCE)));

  if (references.length === 0) return configSets;

  const named = references.map((rule) => ({ ...rule, name: rule.comment ?? rule.name, comment: rule.config }));

  return [...configSets, buildRuleSet(PROJECT_REFERENCE, translate('guards.boundaries.projectReference'), named)];
}

function listUnreadSources(report: ViewData, configs: readonly BoundaryConfigSummary[]): GuardSource[] {
  const known = new Set(configs.map((config) => config.path));
  const sources = (report.coverage.guard_sources ?? []).filter((source) => source.kind === 'dependency_boundary' && !known.has(source.path));
  const toolsWithTests = new Set(sources.filter((source) => !PROJECT_FILE.test(source.path)).map((source) => source.tool));

  return sources.filter((source) => !PROJECT_FILE.test(source.path) || !toolsWithTests.has(source.tool));
}

export function buildBoundaryRules(report: ViewData): BoundaryRules {
  const dependencies = report.architecture?.dependencies;
  const rules = dependencies?.boundary_rules ?? [];
  const configs = dependencies?.boundary_configs ?? [];

  return {
    rules,
    lines: countLines(dependencies?.levels ?? [], dependencies?.units ?? []),
    ruleSets: buildRuleSets(rules),
    skippedRules: configs.flatMap((config) => config.skipped_rules ?? []),
    unreadSources: listUnreadSources(report, configs),
    unreadableConfigs: configs.filter((config) => config.status === 'unreadable'),
  };
}

export function describeBoundaries(boundaries: BoundaryRules, violationCount: number): string {
  const [unreadable] = boundaries.unreadableConfigs;

  if (violationCount > 0) return translatePlural('guards.boundaries.violated', violationCount);
  if (unreadable !== undefined) return translate('guards.boundaries.unreadable', { path: unreadable.path });
  if (boundaries.rules.length > 0) return translatePlural('guards.boundaries.clear', boundaries.rules.length);

  return boundaries.unreadSources.length > 0 ? translatePlural('guards.boundaries.unmapped', boundaries.unreadSources.length) : translate('guards.boundaries.none');
}
