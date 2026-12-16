import { translate } from '../i18n/translate';
import type { ComplexityRule, GuardSource } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { buildComplexitySheets } from './complexity-sheet';
import type { GuardSourceGroup } from './guard-groups';

type ComplexityRegion = ComplexityRule['region'];
type ComplexityStatus = 'pass' | 'warn' | 'uncovered';

export interface ComplexityCheck {
  status: ComplexityStatus;
  summary: string;
  sources: GuardSource[];
  sourceGroups: GuardSourceGroup[];
}

const REGIONS: readonly ComplexityRegion[] = ['frontend', 'backend'];

export function listPresentRegions(report: ViewData): ComplexityRegion[] {
  const projects = report.coverage.projects;
  const present = { frontend: projects.some((project) => project.assembly === undefined), backend: projects.some((project) => project.assembly !== undefined) };

  return REGIONS.filter((region) => present[region]);
}

function countActiveRules(rules: readonly ComplexityRule[], region: ComplexityRegion): number {
  return rules.filter((rule) => rule.region === region && rule.severity !== 'off').length;
}

function describeRule(rule: ComplexityRule): string {
  const metric = translate(`guards.complexity.metric.${rule.metric}`);
  const files = (rule.files ?? []).join(', ');

  if (rule.severity === 'off') {
    return translate('guards.complexity.ruleOff', { metric, rule: rule.rule, files });
  }

  const limit = translate(rule.default_threshold === true ? 'guards.complexity.ruleDefaultLimit' : 'guards.complexity.ruleLimit', { metric, rule: rule.rule, threshold: rule.threshold ?? 0, severity: translate(`guards.complexity.severity.${rule.severity}`) });

  return files === '' ? limit : translate('guards.complexity.ruleScoped', { limit, files });
}

function groupRuleSources(rules: readonly ComplexityRule[]): GuardSource[] {
  const sourcesByConfig = new Map<string, GuardSource>();

  for (const rule of rules) {
    const key = `${rule.tool}\u0000${rule.config}`;
    const source = sourcesByConfig.get(key) ?? { kind: 'framework_guard', tool: rule.tool, path: rule.config, rules: [] };

    source.rules = [...(source.rules ?? []), describeRule(rule)];
    sourcesByConfig.set(key, source);
  }

  return [...sourcesByConfig.values()];
}

function buildMissingGroup(region: ComplexityRegion): GuardSourceGroup {
  const title = translate(`guards.complexity.region.${region}`);

  return { id: `complexity-${region}`, title, subtitle: translate('guards.complexity.missing.label'), governedUnits: [], sources: [], missingHint: translate(`guards.complexity.missing.hint.${region}`) };
}

function listRegionGroups(rules: readonly ComplexityRule[], regions: readonly ComplexityRegion[]): GuardSourceGroup[] {
  const isMissing = (region: ComplexityRegion) => regions.includes(region) && countActiveRules(rules, region) === 0;
  const missing = REGIONS.filter(isMissing).map(buildMissingGroup);
  const configured = REGIONS.filter((region) => !isMissing(region)).flatMap((region) => buildRegionGroup(rules, region) ?? []);

  return [...missing, ...configured];
}

function buildRegionGroup(rules: readonly ComplexityRule[], region: ComplexityRegion): GuardSourceGroup | undefined {
  const regionRules = rules.filter((rule) => rule.region === region);
  const sources = groupRuleSources(regionRules);

  if (sources.length === 0) return undefined;

  const subtitle = translate('guards.topics.groupMeta', { files: sources.length, rules: countActiveRules(rules, region) });

  return { id: `complexity-${region}`, title: translate(`guards.complexity.region.${region}`), subtitle, governedUnits: [], sources, complexitySheets: buildComplexitySheets(regionRules) };
}

function describeRegionSummary(rules: readonly ComplexityRule[], region: ComplexityRegion): string {
  const count = countActiveRules(rules, region);
  const name = translate(`guards.complexity.region.${region}`);

  return count > 0 ? translate('guards.checkSummary.complexityRegion', { region: name, count }) : translate('guards.checkSummary.complexityRegionNone', { region: name });
}

function resolveStatus(rules: readonly ComplexityRule[], regions: readonly ComplexityRegion[]): ComplexityStatus {
  if (!rules.some((rule) => rule.severity !== 'off')) return 'uncovered';

  return regions.every((region) => countActiveRules(rules, region) > 0) ? 'pass' : 'warn';
}

export function buildComplexityCheck(report: ViewData): ComplexityCheck {
  const rules = report.coverage.complexity_rules ?? [];
  const regions = listPresentRegions(report);
  const status = resolveStatus(rules, regions);
  const summary = status === 'uncovered' ? translate('guards.checkSummary.complexityUncovered') : regions.map((region) => describeRegionSummary(rules, region)).join(translate('guards.complexity.summarySeparator'));
  const sourceGroups = listRegionGroups(rules, regions);

  return { status, summary, sources: sourceGroups.flatMap((group) => group.sources), sourceGroups };
}
