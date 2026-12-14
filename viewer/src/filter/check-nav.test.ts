import { describe, expect, it } from 'vitest';
import type { GuardCategory, GuardCheck, GuardStatus } from './architecture-guards';
import { buildCheckNav } from './check-nav';

const check = (id: string, category: GuardCategory, status: GuardStatus): GuardCheck => ({ id, category, status, titleKey: id, descriptionKey: id, summary: '', sources: [], sourceGroups: [], findings: [] });

describe('側欄的檢查項目', () => {
  it('依類別分組，類別照相依、覆蓋、框架排，組內嚴重的在前', () => {
    const nav = buildCheckNav([check('lint', 'framework', 'uncovered'), check('layers', 'dependency', 'warn'), check('cycles', 'dependency', 'block'), check('tests', 'coverage', 'warn')]);

    expect(nav.groups.map((group) => [group.category, group.checks.map((item) => item.id)])).toEqual([
      ['dependency', ['cycles', 'layers']],
      ['coverage', ['tests']],
      ['framework', ['lint']],
    ]);
  });

  it('過關的不放在類別裡，另外收成一組；沒有未過關項目的類別不出現', () => {
    const nav = buildCheckNav([check('cycles', 'dependency', 'pass'), check('tests', 'coverage', 'warn')]);

    expect(nav.groups.map((group) => group.category)).toEqual(['coverage']);
    expect(nav.passed.map((item) => item.id)).toEqual(['cycles']);
  });
});
