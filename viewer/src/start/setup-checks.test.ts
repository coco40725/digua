import { describe, expect, it } from 'vitest';
import { listFailedChecks, parseSetupChecks } from './setup-checks';

const CHECKS = JSON.stringify({
  checks: [
    { id: 'git', name: 'git', required: true, passed: true, found: 'git version 2.43.0', hint: null },
    { id: 'gh', name: 'GitHub CLI (gh)', required: false, passed: false, found: null, hint: 'brew install gh' },
    { id: 'node', name: 'Node.js', required: true, passed: false, found: '18.19.0', hint: 'brew install node' },
    { name: 'no id' },
  ],
});

describe('起始頁的環境檢查', () => {
  it('只列沒過的項目，必要的排在選用的前面', () => {
    const failed = listFailedChecks(parseSetupChecks(CHECKS));

    expect(failed.map((check) => check.id)).toEqual(['node', 'gh']);
    expect(failed[0]).toEqual({ id: 'node', name: 'Node.js', required: true, passed: false, found: '18.19.0', hint: 'brew install node' });
  });

  it('伺服器沒給清單時當成沒有任何檢查', () => {
    expect(parseSetupChecks('{}')).toEqual([]);
  });
});
