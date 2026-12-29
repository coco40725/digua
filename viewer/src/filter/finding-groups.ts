import type { GuardFinding } from './architecture-guards';

export interface FindingGroup {
  key: string;
  scopeName: string;
  findings: GuardFinding[];
}

const ROOT_KEY = 'root';
const REGION_PREFIX = /^[^:]+:/;

const readBreakReferences = (finding: GuardFinding) => finding.breakReferences ?? Number.POSITIVE_INFINITY;

export function describeScope(finding: GuardFinding): string {
  return (finding.scope ?? '').replace(REGION_PREFIX, '');
}

export function sortByBreaks(findings: readonly GuardFinding[]): GuardFinding[] {
  return [...findings].sort((one, other) => readBreakReferences(one) - readBreakReferences(other) || describeScope(one).localeCompare(describeScope(other)));
}

export function groupFindings(findings: readonly GuardFinding[]): FindingGroup[] {
  const groupsByKey = new Map<string, FindingGroup>();

  for (const finding of findings) {
    const key = finding.scope ?? ROOT_KEY;
    const group = groupsByKey.get(key) ?? { key, scopeName: describeScope(finding), findings: [] };

    group.findings.push(finding);
    groupsByKey.set(key, group);
  }

  return [...groupsByKey.values()].sort((one, other) => other.findings.length - one.findings.length || one.scopeName.localeCompare(other.scopeName));
}
