import { describeSourceLink } from '../../view-data/source-links';
import { describe, expect, it } from 'vitest';

describe('功能：詳細資料', () => {
  describe('規則：原始碼連結寫出會打開哪個網站', () => {
    it('GitHub 寫 GitHub、GitLab 寫 GitLab，認不出來就寫「打開原始碼」', () => {
      expect(describeSourceLink('https://github.com/coco/shop/blob/abc/src/a.ts#L3')).toBe('在 GitHub 打開');
      expect(describeSourceLink('https://gitlab.example.com/shop/shop/-/blob/abc/a.cs#L1')).toBe('在 GitLab 打開');
      expect(describeSourceLink('https://git.example.com/shop/a.cs')).toBe('打開原始碼');
      expect(describeSourceLink('not a url')).toBe('打開原始碼');
    });
  });
});
