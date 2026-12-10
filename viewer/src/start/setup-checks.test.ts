import { describe, expect, it } from 'vitest';
import { listMissingNames, parseSetupChecks } from './setup-checks';

const CHECKS = JSON.stringify({
  checks: [
    { id: 'git', name: 'git', available: true, found: 'git version 2.43.0', purpose: 'Reads the repo.', hint: null },
    { id: 'gh', name: 'GitHub CLI (gh)', available: false, found: null, purpose: 'Used for GitHub MR links.', hint: 'brew install gh' },
    { id: 'node', name: 'Node.js', available: true, found: '18.19.0 (/usr/bin/node)', purpose: 'Needed for TypeScript.', hint: null },
    { name: 'no id' },
  ],
});

describe('起始頁的環境清單', () => {
  it('照伺服器的順序列出每一項，找到什麼、拿來做什麼都留著', () => {
    const checks = parseSetupChecks(CHECKS);

    expect(checks.map((check) => check.id)).toEqual(['git', 'gh', 'node']);
    expect(checks[1]).toEqual({ id: 'gh', name: 'GitHub CLI (gh)', available: false, found: null, purpose: 'Used for GitHub MR links.', hint: 'brew install gh' });
  });

  it('摘要只點名沒找到的項目', () => {
    expect(listMissingNames(parseSetupChecks(CHECKS))).toEqual(['GitHub CLI (gh)']);
  });

  it('伺服器沒給清單時當成沒有任何項目', () => {
    expect(parseSetupChecks('{}')).toEqual([]);
  });
});
