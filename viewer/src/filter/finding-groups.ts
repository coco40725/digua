import type { GuardFinding } from './architecture-guards';

export interface FindingGroup {
  key: string;
  scopeName: string;
  findings: GuardFinding[];
}

export interface FindingSummary {
  count: number;
  groupCount: number;
  singleBreakCount: number;
}

const ROOT_KEY = 'root';
const NO_SCOPE_KEY = '';

const REGION_PREFIX = /^[^:]+:/;

const readBreakReferences = (finding: GuardFinding) => finding.breakReferences ?? Number.POSITIVE_INFINITY;

function findGroupKey(finding: GuardFinding): string {
  if (finding.scope === undefined) return NO_SCOPE_KEY;

  return finding.scope ?? ROOT_KEY;
}

function describeScope(finding: GuardFinding): string {
  return typeof finding.scope === 'string' ? finding.scope.replace(REGION_PREFIX, '') : finding.detail;
}

function compareFindings(one: GuardFinding, other: GuardFinding): number {
  return readBreakReferences(one) - readBreakReferences(other);
}

function findFewestBreaks(group: FindingGroup): number {
  return Math.min(...group.findings.map(readBreakReferences));
}

function compareGroups(one: FindingGroup, other: FindingGroup): number {
  return findFewestBreaks(one) - findFewestBreaks(other) || other.findings.length - one.findings.length || one.scopeName.localeCompare(other.scopeName);
}

export function groupFindings(findings: readonly GuardFinding[]): FindingGroup[] {
  const groupsByKey = new Map<string, FindingGroup>();

  for (const finding of findings) {
    const key = findGroupKey(finding);
    const group = groupsByKey.get(key) ?? { key, scopeName: describeScope(finding), findings: [] };

    group.findings.push(finding);
    groupsByKey.set(key, group);
  }

  const groups = [...groupsByKey.values()].map((group) => ({ ...group, findings: [...group.findings].sort(compareFindings) }));

  return groups.sort(compareGroups);
}

export function countFindings(groups: readonly FindingGroup[]): FindingSummary {
  const findings = groups.flatMap((group) => group.findings);

  return { count: findings.length, groupCount: groups.length, singleBreakCount: findings.filter((finding) => finding.breakReferences === 1).length };
}
