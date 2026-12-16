import { translate } from '../i18n/translate';
import type { GuardSource, UnusedImportRule } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { listPresentRegions } from './complexity-guards';
import type { GuardSourceGroup } from './guard-groups';

type UnusedImportRegion = UnusedImportRule['region'];
type UnusedImportStatus = 'pass' | 'warn' | 'uncovered';

export interface UnusedImportCheck {
  status: UnusedImportStatus;
  summary: string;
  sources: GuardSource[];
  sourceGroups: GuardSourceGroup[];
}

const REGIONS: readonly UnusedImportRegion[] = ['frontend', 'backend'];
const FILE_ONLY_TOOL = 'knip';
const PRESET_RULE = '@typescript-eslint/no-unused-vars';
const UNUSED_IMPORTS_RULE = 'unused-imports/no-unused-imports';

function isActiveRule(rule: UnusedImportRule, region: UnusedImportRegion): boolean {
  return rule.region === region && rule.severity !== 'off' && rule.tool !== FILE_ONLY_TOOL;
}

function countActiveRules(rules: readonly UnusedImportRule[], region: UnusedImportRegion): number {
  return rules.filter((rule) => isActiveRule(rule, region)).length;
}

function isBuildEnforced(rule: UnusedImportRule): boolean {
  return rule.enforced_in_build === true && rule.documentation_file === true;
}

function isBackendIdeOnly(rules: readonly UnusedImportRule[], regions: readonly UnusedImportRegion[]): boolean {
  const active = rules.filter((rule) => isActiveRule(rule, 'backend'));

  return regions.includes('backend') && active.length > 0 && !active.some(isBuildEnforced);
}

function describeBackendRule(rule: UnusedImportRule, level: 'error' | 'warn'): string {
  const named = { rule: rule.rule, severity: translate(`guards.unusedImports.severity.${level}`), level: translate(`guards.unusedImports.level.${level}`) };

  if (isBuildEnforced(rule)) return translate('guards.unusedImports.build.enforced', named);

  return translate(rule.enforced_in_build === true ? 'guards.unusedImports.build.noDocumentation' : 'guards.unusedImports.build.ideOnly', named);
}

function describeActiveRule(rule: UnusedImportRule): string {
  const level = rule.severity === 'error' ? 'error' : 'warn';
  const severity = translate(`guards.unusedImports.severity.${level}`);

  if (rule.region === 'backend') return describeBackendRule(rule, level);

  return rule.preset === undefined ? translate('guards.unusedImports.rule', { rule: rule.rule, severity }) : translate('guards.unusedImports.rulePreset', { rule: rule.rule, severity, preset: rule.preset });
}

function describeRule(rule: UnusedImportRule): string {
  const files = (rule.files ?? []).join(', ');

  if (rule.tool === FILE_ONLY_TOOL) return translate('guards.unusedImports.knip');
  if (rule.severity === 'off') return translate('guards.unusedImports.ruleOff', { rule: rule.rule, files });

  const text = describeActiveRule(rule);

  return files === '' ? text : translate('guards.unusedImports.ruleScoped', { text, files });
}

function groupRuleSources(rules: readonly UnusedImportRule[]): GuardSource[] {
  const sourcesByConfig = new Map<string, GuardSource>();

  for (const rule of rules) {
    const key = `${rule.tool}\u0000${rule.config}`;
    const source = sourcesByConfig.get(key) ?? { kind: 'framework_guard', tool: rule.tool, path: rule.config, rules: [] };

    source.rules = [...(source.rules ?? []), describeRule(rule)];
    sourcesByConfig.set(key, source);
  }

  return [...sourcesByConfig.values()];
}

function buildMissingGroup(region: UnusedImportRegion): GuardSourceGroup {
  const missingHint = translate(`guards.unusedImports.missing.hint.${region}`, { presetRule: PRESET_RULE, importsRule: UNUSED_IMPORTS_RULE });

  return { id: `unused-imports-${region}-missing`, title: translate(`guards.complexity.region.${region}`), subtitle: translate('guards.unusedImports.missing.label'), governedUnits: [], sources: [], missingHint };
}

function buildIdeOnlyGroup(rules: readonly UnusedImportRule[]): GuardSourceGroup {
  const isEnforced = rules.some((rule) => isActiveRule(rule, 'backend') && rule.enforced_in_build === true);
  const missingHint = translate(isEnforced ? 'guards.unusedImports.ideOnly.hintDocumentation' : 'guards.unusedImports.ideOnly.hint');

  return { id: 'unused-imports-backend-build', title: translate('guards.complexity.region.backend'), subtitle: translate('guards.unusedImports.ideOnly.label'), governedUnits: [], sources: [], missingHint };
}

function buildRegionGroup(rules: readonly UnusedImportRule[], region: UnusedImportRegion): GuardSourceGroup | undefined {
  const sources = groupRuleSources(rules.filter((rule) => rule.region === region));

  if (sources.length === 0) return undefined;

  const subtitle = translate('guards.topics.groupMeta', { files: sources.length, rules: countActiveRules(rules, region) });

  return { id: `unused-imports-${region}`, title: translate(`guards.complexity.region.${region}`), subtitle, governedUnits: [], sources };
}

function listRegionGroups(rules: readonly UnusedImportRule[], regions: readonly UnusedImportRegion[]): GuardSourceGroup[] {
  const missing = REGIONS.filter((region) => regions.includes(region) && countActiveRules(rules, region) === 0).map(buildMissingGroup);
  const ideOnly = isBackendIdeOnly(rules, regions) ? [buildIdeOnlyGroup(rules)] : [];
  const configured = REGIONS.flatMap((region) => buildRegionGroup(rules, region) ?? []);

  return [...missing, ...ideOnly, ...configured];
}

function describeRegionSummary(rules: readonly UnusedImportRule[], regions: readonly UnusedImportRegion[], region: UnusedImportRegion): string {
  const count = countActiveRules(rules, region);
  const name = translate(`guards.complexity.region.${region}`);

  if (count === 0) return translate('guards.checkSummary.unusedImportsRegionNone', { region: name });
  if (region === 'backend' && isBackendIdeOnly(rules, regions)) return translate('guards.checkSummary.unusedImportsIdeOnly', { region: name, count });

  return translate('guards.checkSummary.unusedImportsRegion', { region: name, count });
}

function resolveStatus(rules: readonly UnusedImportRule[], regions: readonly UnusedImportRegion[]): UnusedImportStatus {
  const hasActive = REGIONS.some((region) => countActiveRules(rules, region) > 0);

  if (!hasActive || regions.some((region) => countActiveRules(rules, region) === 0)) return 'uncovered';

  return isBackendIdeOnly(rules, regions) ? 'warn' : 'pass';
}

export function buildUnusedImportCheck(report: ViewData): UnusedImportCheck {
  const rules = report.coverage.unused_import_rules ?? [];
  const regions = listPresentRegions(report);
  const status = resolveStatus(rules, regions);
  const summaries = regions.map((region) => describeRegionSummary(rules, regions, region));
  const hasActive = REGIONS.some((region) => countActiveRules(rules, region) > 0);
  const summary = !hasActive ? translate('guards.checkSummary.unusedImportsUncovered') : summaries.join(translate('guards.complexity.summarySeparator'));
  const sourceGroups = listRegionGroups(rules, regions);

  return { status, summary, sources: sourceGroups.flatMap((group) => group.sources), sourceGroups };
}
