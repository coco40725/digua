import { describe, expect, it } from 'vitest';
import type { GuardFinding } from './architecture-guards';
import { groupFindings, countFindings } from './finding-groups';

const cycle = (id: string, scope: string | null, detail: string, breakReferences?: number): GuardFinding => ({
  id,
  checkId: 'cycles',
  title: id,
  reason: '',
  detail,
  scope,
  severity: 'block',
  ...(breakReferences === undefined ? {} : { breakReferences }),
});

describe('finding 依所在的層分組', () => {
  it('同一層的放在一組，組名是層的完整路徑，拿掉前端、後端的區名', () => {
    const groups = groupFindings([cycle('a', 'backend:Ims.Core/Forms', 'Forms', 3), cycle('b', 'frontend:eform/api', 'api', 2), cycle('c', 'backend:Ims.Core/Forms', 'Forms', 5)]);

    expect(groups.map((group) => [group.scopeName, group.findings.map((finding) => finding.id)])).toEqual([
      ['eform/api', ['b']],
      ['Ims.Core/Forms', ['a', 'c']],
    ]);
  });

  it('最好拆的排前面：組內照拆幾條引用排，組照組裡最少的那個排', () => {
    const groups = groupFindings([cycle('hard', 'one', 'one', 9), cycle('easy', 'one', 'one', 1), cycle('medium', 'two', 'two', 2)]);

    expect(groups.map((group) => group.findings.map((finding) => finding.id))).toEqual([['easy', 'hard'], ['medium']]);
  });

  it('最上層（scope 是 null）和沒有層的項目各自一組，不混在一起', () => {
    const coverage: GuardFinding = { id: 'class', checkId: 'test-coverage', title: 'Shop', reason: '', detail: 'Shop', severity: 'warn' };
    const groups = groupFindings([cycle('top', null, '', 1), coverage]);

    expect(groups.map((group) => group.key)).toEqual(['root', '']);
  });

  it('摘要數出幾筆、幾層、拆一條就斷的有幾個', () => {
    const groups = groupFindings([cycle('a', 'one', 'one', 1), cycle('b', 'one', 'one', 1), cycle('c', 'two', 'two', 4), cycle('d', 'three', 'three')]);

    expect(countFindings(groups)).toEqual({ count: 4, groupCount: 3, singleBreakCount: 2 });
  });
});
