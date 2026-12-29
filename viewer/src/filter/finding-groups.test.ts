import { describe, expect, it } from 'vitest';
import type { GuardFinding } from './architecture-guards';
import { groupFindings, sortByBreaks } from './finding-groups';

const finding = (id: string, scope: string | null, breakReferences?: number): GuardFinding => ({
  id,
  checkId: 'cycles',
  title: id,
  reason: '',
  cause: '',
  detail: '',
  scope,
  ...(breakReferences === undefined ? {} : { breakReferences }),
});

describe('finding 的順序和分組', () => {
  it('循環照拆幾條引用就斷由少到多排，沒有資料的放最後', () => {
    const sorted = sortByBreaks([finding('unknown', 'one'), finding('hard', 'one', 9), finding('easy', 'two', 1)]);

    expect(sorted.map((item) => item.id)).toEqual(['easy', 'hard', 'unknown']);
  });

  it('同一層的放在一組，多的在前；組名是層的完整路徑，拿掉前端、後端的區名', () => {
    const groups = groupFindings([finding('a', 'frontend:eform/api'), finding('b', 'backend:Ims.Core/Forms'), finding('c', 'backend:Ims.Core/Forms'), finding('top', null)]);

    expect(groups.map((group) => [group.scopeName, group.findings.map((item) => item.id)])).toEqual([
      ['Ims.Core/Forms', ['b', 'c']],
      ['', ['top']],
      ['eform/api', ['a']],
    ]);
  });
});
