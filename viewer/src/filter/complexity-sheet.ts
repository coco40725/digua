import { translate } from '../i18n/translate';
import type { ComplexityRule } from '../view-data/architecture';

type ComplexityMetric = ComplexityRule['metric'];
type ComplexityTone = 'block' | 'warn';

interface ComplexitySeverity {
  tone: ComplexityTone;
  label: string;
}

interface ComplexityLimit {
  value: string;
  isDefault: boolean;
  severity: ComplexitySeverity;
}

interface ComplexityScopedLimit extends ComplexityLimit {
  files: string[];
}

export interface ComplexityLimitRow {
  metric: string;
  rule: string;
  limit?: ComplexityLimit;
  scoped: ComplexityScopedLimit[];
}

interface ComplexityExemption {
  files: string[];
  metrics: string;
}

export interface ComplexitySheet {
  tool: string;
  path: string;
  severity?: ComplexitySeverity;
  limitRows: ComplexityLimitRow[];
  exemptions: ComplexityExemption[];
}

const METRIC_ORDER: readonly ComplexityMetric[] = ['file_lines', 'function_lines', 'statements', 'depth', 'params', 'cognitive', 'cyclomatic'];

function compareMetricOrder(left: ComplexityRule, right: ComplexityRule): number {
  return METRIC_ORDER.indexOf(left.metric) - METRIC_ORDER.indexOf(right.metric);
}

function describeSeverity(rule: ComplexityRule): ComplexitySeverity {
  const tone: ComplexityTone = rule.severity === 'error' ? 'block' : 'warn';

  return { tone, label: translate(`guards.complexity.sheet.severity.${tone}`) };
}

function describeLimit(rule: ComplexityRule): ComplexityLimit {
  return { value: translate(`guards.complexity.sheet.unit.${rule.metric}`, { count: rule.threshold ?? 0 }), isDefault: rule.default_threshold === true, severity: describeSeverity(rule) };
}

function addLimit(row: ComplexityLimitRow, rule: ComplexityRule): ComplexityLimitRow {
  const files = rule.files ?? [];

  return files.length === 0 ? { ...row, limit: describeLimit(rule) } : { ...row, scoped: [...row.scoped, { ...describeLimit(rule), files }] };
}

function buildRows(activeRules: readonly ComplexityRule[]): ComplexityLimitRow[] {
  const rowsByMetric = new Map<string, ComplexityLimitRow>();

  for (const rule of activeRules) {
    const key = `${rule.metric}\u0000${rule.rule}`;
    const row = rowsByMetric.get(key) ?? { metric: translate(`guards.complexity.metric.${rule.metric}`), rule: rule.rule, scoped: [] };

    rowsByMetric.set(key, addLimit(row, rule));
  }

  return [...rowsByMetric.values()];
}

function describeExemptMetrics(metrics: readonly ComplexityMetric[], checked: ReadonlySet<ComplexityMetric>): string {
  if (checked.size > 1 && [...checked].every((metric) => metrics.includes(metric))) return translate('guards.complexity.sheet.allMetrics');

  return metrics.map((metric) => translate(`guards.complexity.metric.${metric}`)).join(translate('guards.complexity.sheet.metricSeparator'));
}

function buildExemptions(offRules: readonly ComplexityRule[], checked: ReadonlySet<ComplexityMetric>): ComplexityExemption[] {
  const metricsByFiles = new Map<string, { files: string[]; metrics: ComplexityMetric[] }>();

  for (const rule of offRules) {
    const files = rule.files ?? [];
    const key = files.join('\u0000');
    const entry = metricsByFiles.get(key) ?? { files: files.length === 0 ? [translate('guards.complexity.sheet.everywhere')] : files, metrics: [] };

    if (!entry.metrics.includes(rule.metric)) entry.metrics.push(rule.metric);
    metricsByFiles.set(key, entry);
  }

  return [...metricsByFiles.values()].map((entry) => ({ files: entry.files, metrics: describeExemptMetrics(entry.metrics, checked) }));
}

function findSharedSeverity(activeRules: readonly ComplexityRule[]): ComplexitySeverity | undefined {
  const severities = new Set(activeRules.map((rule) => rule.severity));
  const [first] = activeRules;

  return severities.size === 1 && first !== undefined ? describeSeverity(first) : undefined;
}

function buildSheet(configRules: readonly ComplexityRule[]): ComplexitySheet {
  const ordered = [...configRules].sort(compareMetricOrder);
  const activeRules = ordered.filter((rule) => rule.severity !== 'off');
  const checked = new Set(activeRules.map((rule) => rule.metric));

  return {
    tool: configRules[0]?.tool ?? '',
    path: configRules[0]?.config ?? '',
    severity: findSharedSeverity(activeRules),
    limitRows: buildRows(activeRules),
    exemptions: buildExemptions(ordered.filter((rule) => rule.severity === 'off'), checked),
  };
}

export function buildComplexitySheets(rules: readonly ComplexityRule[]): ComplexitySheet[] {
  const rulesByConfig = new Map<string, ComplexityRule[]>();

  for (const rule of rules) {
    const key = `${rule.tool}\u0000${rule.config}`;

    rulesByConfig.set(key, [...(rulesByConfig.get(key) ?? []), rule]);
  }

  return [...rulesByConfig.values()].map(buildSheet);
}
