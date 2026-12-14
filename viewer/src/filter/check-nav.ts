import type { GuardCategory, GuardCheck, GuardStatus } from './architecture-guards';

interface CheckNavGroup {
  category: GuardCategory;
  checks: GuardCheck[];
}

export interface CheckNav {
  groups: CheckNavGroup[];
  passed: GuardCheck[];
}

const CATEGORY_ORDER: readonly GuardCategory[] = ['dependency', 'coverage', 'framework'];
const STATUS_ORDER: Readonly<Record<GuardStatus, number>> = { block: 0, warn: 1, uncovered: 2, pass: 3 };

const compareStatus = (one: GuardCheck, other: GuardCheck) => STATUS_ORDER[one.status] - STATUS_ORDER[other.status];

export function buildCheckNav(checks: readonly GuardCheck[]): CheckNav {
  const open = checks.filter((check) => check.status !== 'pass');
  const groups = CATEGORY_ORDER.map((category) => ({ category, checks: open.filter((check) => check.category === category).sort(compareStatus) }));

  return { groups: groups.filter((group) => group.checks.length > 0), passed: checks.filter((check) => check.status === 'pass') };
}
