import { translate } from '../i18n/translate';
import type { GuardSource } from '../view-data/architecture';
import { listArchitectureTestSources } from '../view-data/class-uses';
import type { ViewData } from '../view-data/view-data';
import { buildCodeRuleRegion, buildCodeRuleRows, hasActiveRule, type CodeRuleRegion, type CodeRuleRow } from './code-rule-table';
import { listLintRules, readIdeOnlyCause, type LintRegion, type LintRule } from './lint-rules';
import type { RuleRow } from './rule-groups';

type RuleKind = 'complexity' | 'unused_import';

interface HintEntry {
  names: string[];
  key: 'eslint' | 'cyclomatic' | 'sonar' | 'eslintUnused' | 'tsc' | 'ide' | 'build';
}

interface CodeRuleHints {
  region: LintRegion;
  ruleRows: RuleRow[];
}

export interface CodeRules {
  summary: string;
  needsAttention: boolean;
  tableRows: CodeRuleRow[];
  regions: CodeRuleRegion[];
  hints: CodeRuleHints[];
  frameworkSources: GuardSource[];
  architectureTests: GuardSource[];
}

const REGIONS: readonly LintRegion[] = ['frontend', 'backend'];
const KINDS: readonly RuleKind[] = ['complexity', 'unused_import'];
const HINTS: Record<RuleKind, Record<LintRegion, readonly HintEntry[]>> = {
  complexity: {
    frontend: [{ names: ['sonarjs/cognitive-complexity', 'max-lines-per-function', 'max-depth', 'max-statements', 'max-params', 'max-lines'], key: 'eslint' }],
    backend: [{ names: ['dotnet_diagnostic.CA1502.severity'], key: 'cyclomatic' }, { names: ['S3776', 'S138', 'S134', 'S107'], key: 'sonar' }],
  },
  unused_import: {
    frontend: [{ names: ['@typescript-eslint/no-unused-vars', 'unused-imports/no-unused-imports'], key: 'eslintUnused' }, { names: ['noUnusedLocals: true'], key: 'tsc' }],
    backend: [{ names: ['dotnet_diagnostic.IDE0005.severity'], key: 'ide' }, { names: ['EnforceCodeStyleInBuild', 'GenerateDocumentationFile'], key: 'build' }],
  },
};

function listPresentRegions(report: ViewData): LintRegion[] {
  const { projects } = report.coverage;
  const present = { frontend: projects.some((project) => project.assembly === undefined), backend: projects.some((project) => project.assembly !== undefined) };

  return REGIONS.filter((region) => present[region]);
}

function listGaps(rules: readonly LintRule[], region: LintRegion): RuleKind[] {
  return KINDS.filter((kind) => !hasActiveRule(rules, region, kind));
}

function describeGapName(region: LintRegion, kind: RuleKind): string {
  return kind === 'complexity' ? translate('guards.codeRules.gap.complexity') : translate(`guards.codeRules.gap.unused.${region}`);
}

function describeRegionGap(region: LintRegion, gaps: readonly RuleKind[]): string[] {
  if (gaps.length === 0) return [];

  const kinds = gaps.map((kind) => describeGapName(region, kind)).join(translate('guards.list.separator'));

  return [translate('guards.codeRules.gap.region', { region: translate(`guards.region.${region}`), kinds })];
}

function buildHints(region: LintRegion, gaps: readonly RuleKind[], ideOnlyCause: ReturnType<typeof readIdeOnlyCause>): CodeRuleHints[] {
  const buildSettings = ideOnlyCause === 'documentation' ? ['GenerateDocumentationFile'] : ['EnforceCodeStyleInBuild', 'GenerateDocumentationFile'];
  const ideOnlyRows = region === 'backend' && ideOnlyCause !== undefined ? [{ names: buildSettings, note: translate('guards.codeRules.hint.build') }] : [];
  const missingRows = gaps.flatMap((kind) => HINTS[kind][region]).map(({ names, key }) => ({ names, note: translate(`guards.codeRules.hint.${key}`) }));
  const ruleRows = [...missingRows, ...ideOnlyRows];

  return ruleRows.length === 0 ? [] : [{ region, ruleRows }];
}

function collectSources(report: ViewData): Pick<CodeRules, 'frameworkSources' | 'architectureTests'> {
  const scanned = report.coverage.guard_sources ?? [];
  const testsByPath = new Map([...scanned.filter((source) => source.kind === 'architecture_test'), ...listArchitectureTestSources(report)].reverse().map((source) => [source.path, source]));

  return { frameworkSources: scanned.filter((source) => source.kind === 'framework_guard'), architectureTests: [...testsByPath.values()].sort((one, other) => one.path.localeCompare(other.path)) };
}

export function buildCodeRules(report: ViewData): CodeRules {
  const rules = listLintRules(report);
  const present = listPresentRegions(report);
  const gapsByRegion = present.map((region) => ({ region, gaps: listGaps(rules, region) }));
  const ideOnlyCause = present.includes('backend') ? readIdeOnlyCause(report) : undefined;
  const sources = collectSources(report);
  const hasNoGuards = sources.frameworkSources.length === 0 && sources.architectureTests.length === 0;
  const problems = [
    ...gapsByRegion.flatMap(({ region, gaps }) => describeRegionGap(region, gaps)),
    ...(ideOnlyCause === undefined ? [] : [translate('guards.codeRules.gap.ideOnly')]),
    ...(hasNoGuards ? [translate('guards.codeRules.gap.framework')] : []),
  ];

  return {
    ...sources,
    summary: problems.length === 0 ? translate('guards.codeRules.clear') : problems.join(translate('guards.codeRules.gap.separator')),
    needsAttention: problems.length > 0,
    tableRows: buildCodeRuleRows(rules, present),
    regions: present.map((region) => buildCodeRuleRegion(rules, region)),
    hints: gapsByRegion.flatMap(({ region, gaps }) => buildHints(region, gaps, ideOnlyCause)),
  };
}
