import { translate } from '../i18n/translate';
import type { ComplexityRule, UnusedImportRule } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';

export type LintRegion = ComplexityRule['region'];
export type LintTopic = ComplexityRule['metric'] | 'unused_import';

export interface LintRule {
  region: LintRegion;
  topic: LintTopic;
  tool: string;
  config: string;
  rule: string;
  severity: ComplexityRule['severity'];
  limit: string;
  notes: string[];
  files: string[];
  countsAsRule: boolean;
}

const FILE_ONLY_TOOL = 'knip';

function isBuildEnforced(rule: UnusedImportRule): boolean {
  return rule.enforced_in_build === true && rule.documentation_file === true;
}

function describeUnusedLimit(rule: UnusedImportRule): string {
  if (rule.region === 'backend' && !isBuildEnforced(rule)) return translate('guards.codeRules.ideOnly');

  return translate(rule.severity === 'warn' ? 'guards.codeRules.warns' : 'guards.codeRules.blocks');
}

function readComplexityRule(rule: ComplexityRule): LintRule {
  return {
    region: rule.region,
    topic: rule.metric,
    tool: rule.tool,
    config: rule.config,
    rule: rule.rule,
    severity: rule.severity,
    limit: translate(`guards.codeRules.unit.${rule.metric}`, { count: rule.threshold ?? 0 }),
    notes: rule.default_threshold === true ? [translate('guards.codeRules.toolDefault')] : [],
    files: rule.files ?? [],
    countsAsRule: true,
  };
}

function readUnusedRule(rule: UnusedImportRule): LintRule {
  const preset = rule.preset === undefined ? [] : [translate('guards.codeRules.preset', { preset: rule.preset })];

  return {
    region: rule.region,
    topic: 'unused_import',
    tool: rule.tool,
    config: rule.config,
    rule: rule.rule,
    severity: rule.severity,
    limit: describeUnusedLimit(rule),
    notes: rule.tool === FILE_ONLY_TOOL ? [translate('guards.codeRules.knip')] : preset,
    files: rule.files ?? [],
    countsAsRule: rule.tool !== FILE_ONLY_TOOL,
  };
}

export function listLintRules(report: ViewData): LintRule[] {
  return [...(report.coverage.complexity_rules ?? []).map(readComplexityRule), ...(report.coverage.unused_import_rules ?? []).map(readUnusedRule)];
}

export function isActiveRule(rule: LintRule): boolean {
  return rule.countsAsRule && rule.severity !== 'off';
}

export function readIdeOnlyCause(report: ViewData): 'build' | 'documentation' | undefined {
  const active = (report.coverage.unused_import_rules ?? []).filter((rule) => rule.region === 'backend' && rule.severity !== 'off');

  if (active.length === 0 || active.some(isBuildEnforced)) return undefined;

  return active.some((rule) => rule.enforced_in_build === true) ? 'documentation' : 'build';
}
