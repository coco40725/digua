import { describe, expect, it } from 'vitest';
import {
  buildEnvironmentRows,
  countMissingChecks,
  extractShortVersion,
  groupSetupChecks,
  parseSetupChecks,
  splitFoundDetail,
} from './setup-checks';

const CHECKS = JSON.stringify({
  checks: [
    { id: 'git', name: 'git', available: true, found: 'git version 2.43.0', purpose: 'Reads the repo.', hint: null },
    { id: 'dotnet', name: '.NET SDK', available: false, found: null, purpose: 'Needed for C#.', hint: 'Install .NET SDK' },
    { id: 'node', name: 'Node.js', available: true, found: '22.12.0 (/usr/bin/node)', purpose: 'Needed for TypeScript.', hint: null },
    { id: 'cache', name: 'cache folder', available: true, found: '/tmp/cache/digua', purpose: 'Reports are saved here.', hint: null },
    { id: 'csharp-extractor', name: 'C# extractor', available: true, found: '/opt/csharp.dll', purpose: 'Reads C#.', hint: null },
    { id: 'typescript-extractor', name: 'TypeScript extractor', available: true, found: '/opt/ts.cjs', purpose: 'Reads TS.', hint: null },
    { name: 'no id' },
  ],
});

describe('起始頁的環境清單', () => {
  it('照伺服器的順序列出每一項，分組成必要環境與語言支援，並計算缺少數', () => {
    const checks = parseSetupChecks(CHECKS);
    const sections = groupSetupChecks(checks);

    expect(checks.map((check) => check.id)).toEqual(['git', 'dotnet', 'node', 'cache', 'csharp-extractor', 'typescript-extractor']);
    expect(countMissingChecks(checks)).toBe(1);
    expect(sections.map((section) => [section.kind, section.checks.map((check) => check.id)])).toEqual([
      ['core', ['git', 'cache']],
      ['languages', ['dotnet', 'node', 'csharp-extractor', 'typescript-extractor']],
    ]);
  });

  it('拆出版本與路徑，側欄精簡列只保留 git、C#、TypeScript 狀態', () => {
    const checks = parseSetupChecks(CHECKS);

    expect(extractShortVersion('git version 2.43.0')).toBe('2.43.0');
    expect(splitFoundDetail('22.12.0 (/usr/bin/node)')).toEqual({ version: '22.12.0', path: '/usr/bin/node' });
    expect(splitFoundDetail('/tmp/cache/digua')).toEqual({ path: '/tmp/cache/digua' });
    expect(buildEnvironmentRows(checks, undefined, undefined)).toEqual([
      { id: 'git', label: 'git', ready: true, value: '2.43.0', missingKey: undefined },
      { id: 'csharp', label: 'C#', ready: false, missingKey: 'runtimeMissing', runtimeName: 'dotnet' },
      { id: 'typescript', label: 'TypeScript', ready: true, value: 'Node 22.12.0' },
    ]);
  });

  it('伺服器沒給清單時當成沒有任何項目', () => {
    expect(parseSetupChecks('{}')).toEqual([]);
  });
});
