import { describe, expect, it } from 'vitest';
import { parseSavedReports } from './saved-reports';

describe('不是規則：格式契約', () => {
  it('伺服器回的欄位換成畫面用的名字', () => {
    const reports = parseSavedReports('[{"label":"architecture-main","title":"系統架構：main","architecture_only":true,"saved_at":1765000000}]');

    expect(reports).toEqual([{ label: 'architecture-main', title: '系統架構：main', architectureOnly: true, savedAt: 1_765_000_000, headBranch: null, headSha: '', committedAt: null, summary: null, outdated: false, rerun: null }]);
  });
});
