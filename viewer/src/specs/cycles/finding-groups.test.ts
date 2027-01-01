import { describe, expect, it } from 'vitest';
import type { GuardFinding } from '../../filter/architecture-guards';
import { groupFindings, sortByBreaks } from '../../filter/finding-groups';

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

describe('功能：循環相依', () => {
  describe('規則：循環照所在的層分組，最好拆的排前面', () => {
    it('拆的引用越少排越前面，沒有資料的放最後', () => {
      const sorted = sortByBreaks([finding('unknown', 'one'), finding('hard', 'one', 9), finding('easy', 'two', 1)]);

      expect(sorted.map((item) => item.id)).toEqual(['easy', 'hard', 'unknown']);
    });

    it('同一層的循環放一組，循環多的組在前，組名是那一層的完整路徑', () => {
      const groups = groupFindings([finding('a', 'frontend:eform/api'), finding('b', 'backend:Ims.Core/Forms'), finding('c', 'backend:Ims.Core/Forms'), finding('top', null)]);

      expect(groups.map((group) => [group.scopeName, group.findings.map((item) => item.id)])).toEqual([
        ['Ims.Core/Forms', ['b', 'c']],
        ['', ['top']],
        ['eform/api', ['a']],
      ]);
    });
  });
});
