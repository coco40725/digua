import { describe, expect, it } from 'vitest';
import { listMatchingBranches } from './branch-matches';

const BRANCHES = ['origin/develop', 'origin/feature/Login', 'origin/main'];

describe('listMatchingBranches', () => {
  it('還沒打字，或欄位裡已經是一個完整的 branch，就列出全部讓人換', () => {
    expect(listMatchingBranches(BRANCHES, '')).toEqual(BRANCHES);
    expect(listMatchingBranches(BRANCHES, 'origin/develop')).toEqual(BRANCHES);
  });

  it('打一段字只留下名字裡有這段字的 branch，不分大小寫', () => {
    expect(listMatchingBranches(BRANCHES, 'login')).toEqual(['origin/feature/Login']);
    expect(listMatchingBranches(BRANCHES, 'nothing')).toEqual([]);
  });
});
