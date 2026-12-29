import { translate } from '../i18n/translate';
import { isActiveRule, type LintRegion, type LintRule, type LintTopic } from './lint-rules';
import type { RuleRow } from './rule-groups';

interface CodeRuleLine {
  limit: string;
  files: string[];
  notes: string[];
}

interface CodeRuleCell {
  region: LintRegion;
  lines: CodeRuleLine[];
  isGap: boolean;
}

export interface CodeRuleRow {
  topic: string;
  label: string;
  cells: CodeRuleCell[];
}

export interface CodeRuleRegion {
  region: LintRegion;
  severityNote: string;
  configs: RuleRow[];
  exemptions: RuleRow[];
}

type RowTopic = LintTopic | 'complexity';

const COMPLEXITY_TOPICS: readonly LintTopic[] = ['file_lines', 'function_lines', 'statements', 'depth', 'params', 'cognitive', 'cyclomatic'];
const SEPARATOR = 'guards.list.separator';

const isComplexity = (rule: LintRule) => rule.topic !== 'unused_import';

export function hasActiveRule(rules: readonly LintRule[], region: LintRegion, kind: 'complexity' | 'unused_import'): boolean {
  return rules.some((rule) => rule.region === region && isActiveRule(rule) && isComplexity(rule) === (kind === 'complexity'));
}

function findSharedSeverity(rules: readonly LintRule[]): LintRule['severity'] | undefined {
  const severities = new Set(rules.filter((rule) => isActiveRule(rule) && isComplexity(rule)).map((rule) => rule.severity));

  return severities.size === 1 ? [...severities][0] : undefined;
}

function describeNotes(rule: LintRule, regionRules: readonly LintRule[]): string[] {
  const isMixed = isComplexity(rule) && findSharedSeverity(regionRules) === undefined;
  const siblings = regionRules.filter((other) => other.topic === rule.topic && isActiveRule(other));
  const hasOtherLimit = siblings.some((other) => other.config !== rule.config && other.limit !== rule.limit);

  return [
    ...rule.notes,
    ...(isMixed ? [translate(rule.severity === 'warn' ? 'guards.codeRules.warns' : 'guards.codeRules.blocks')] : []),
    ...(hasOtherLimit ? [rule.config] : []),
  ];
}

function buildLines(topicRules: readonly LintRule[], regionRules: readonly LintRule[]): CodeRuleLine[] {
  const linesByText = new Map<string, CodeRuleLine>();

  for (const rule of [...topicRules].sort((one, other) => one.files.length - other.files.length)) {
    const line = { limit: rule.limit, files: rule.files, notes: describeNotes(rule, regionRules) };

    linesByText.set([line.limit, ...line.files, ...line.notes].join('\u0000'), line);
  }

  return [...linesByText.values()];
}

function buildCell(rules: readonly LintRule[], region: LintRegion, topic: RowTopic): CodeRuleCell {
  const regionRules = rules.filter((rule) => rule.region === region);

  return {
    region,
    lines: buildLines(regionRules.filter((rule) => rule.topic === topic && isActiveRule(rule)), regionRules),
    isGap: !hasActiveRule(rules, region, topic === 'unused_import' ? 'unused_import' : 'complexity'),
  };
}

export function buildCodeRuleRows(rules: readonly LintRule[], regions: readonly LintRegion[]): CodeRuleRow[] {
  if (regions.length === 0) return [];

  const used = COMPLEXITY_TOPICS.filter((topic) => rules.some((rule) => rule.topic === topic && isActiveRule(rule)));
  const topics: RowTopic[] = [...(used.length === 0 ? ['complexity' as const] : used), 'unused_import'];

  return topics.map((topic) => ({ topic, label: translate(`guards.codeRules.topic.${topic}`), cells: regions.map((region) => buildCell(rules, region, topic)) }));
}

function describeConfigs(rules: readonly LintRule[]): RuleRow[] {
  const rulesByConfig = new Map<string, LintRule[]>();

  for (const rule of rules) rulesByConfig.set(rule.config, [...(rulesByConfig.get(rule.config) ?? []), rule]);

  return [...rulesByConfig].map(([config, members]) => ({ names: [config], note: [...new Set(members.map((rule) => (rule.countsAsRule ? rule.rule : rule.notes.join(''))))].join(translate(SEPARATOR)) }));
}

function describeExemptTopics(topics: ReadonlySet<LintTopic>, checked: ReadonlySet<LintTopic>): string {
  const complexity = [...checked].filter((topic) => topic !== 'unused_import');
  const isEveryLimit = complexity.length > 1 && complexity.every((topic) => topics.has(topic));
  const named = isEveryLimit ? [...topics].filter((topic) => topic === 'unused_import') : [...topics];
  const labels = named.map((topic) => translate(`guards.codeRules.topic.${topic}`));

  return [...(isEveryLimit ? [translate('guards.codeRules.allLimits')] : []), ...labels].join(translate(SEPARATOR));
}

function describeExemptions(rules: readonly LintRule[]): RuleRow[] {
  const checked = new Set(rules.filter(isActiveRule).map((rule) => rule.topic));
  const topicsByFiles = new Map<string, { files: string[]; topics: Set<LintTopic> }>();

  for (const rule of rules.filter((candidate) => candidate.severity === 'off' && candidate.files.length > 0)) {
    const key = rule.files.join('\u0000');
    const entry = topicsByFiles.get(key) ?? { files: rule.files, topics: new Set<LintTopic>() };

    entry.topics.add(rule.topic);
    topicsByFiles.set(key, entry);
  }

  return [...topicsByFiles.values()].map((entry) => ({ names: entry.files, note: describeExemptTopics(entry.topics, checked) }));
}

export function buildCodeRuleRegion(rules: readonly LintRule[], region: LintRegion): CodeRuleRegion {
  const regionRules = rules.filter((rule) => rule.region === region);
  const severity = findSharedSeverity(regionRules);
  const regionName = translate(`guards.region.${region}`);
  const severityNote = severity === undefined ? '' : translate(severity === 'warn' ? 'guards.codeRules.allWarn' : 'guards.codeRules.allBlock', { region: regionName });

  return { region, severityNote, configs: describeConfigs(regionRules), exemptions: describeExemptions(regionRules) };
}
