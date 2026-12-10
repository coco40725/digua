import { describeSourceLink } from './source-links';
import { describe, expect, it } from 'vitest';

describe('原始碼連結的文字', () => {
  it('照網址的主機寫出是 GitHub 還是 GitLab，認不出來就寫打開原始碼', () => {
    expect(describeSourceLink('https://github.com/coco/shop/blob/abc/src/a.ts#L3')).toBe('在 GitHub 打開');
    expect(describeSourceLink('https://gitlab.example.com/shop/shop/-/blob/abc/a.cs#L1')).toBe('在 GitLab 打開');
    expect(describeSourceLink('https://git.example.com/shop/a.cs')).toBe('打開原始碼');
    expect(describeSourceLink('not a url')).toBe('打開原始碼');
  });
});
