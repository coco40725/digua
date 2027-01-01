import { describe, expect, it } from 'vitest';
import { listMatchingBranches } from '../../start/branch-matches';

const BRANCHES = ['origin/develop', 'origin/feature/Login', 'origin/main'];

describe('功能：選要分析的 branch 或 MR', () => {
  describe('規則：選 branch 時，打一段字就只列出名字符合的 branch', () => {
    it('打 `login` 找到 `origin/feature/Login`，打不存在的字就一個都不列', () => {
      expect(listMatchingBranches(BRANCHES, 'login')).toEqual(['origin/feature/Login']);
      expect(listMatchingBranches(BRANCHES, 'nothing')).toEqual([]);
    });

    it('欄位裡是 `origin/develop`，選單照樣列出全部 branch', () => {
      expect(listMatchingBranches(BRANCHES, '')).toEqual(BRANCHES);
      expect(listMatchingBranches(BRANCHES, 'origin/develop')).toEqual(BRANCHES);
    });
  });
});
