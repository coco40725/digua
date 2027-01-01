import { describe, expect, it } from 'vitest';
import { buildEnvironmentRows, countMissingChecks, extractShortVersion, groupSetupChecks, parseSetupChecks, splitFoundDetail } from '../../start/setup-checks';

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

describe('功能：檢查分析環境', () => {
  describe('規則：起始頁列出分析需要的每樣工具，缺的算出幾項', () => {
    it('缺 .NET SDK，寫缺少 1 項；git 和快取資料夾歸在必要環境，其他歸在語言支援', () => {
      const checks = parseSetupChecks(CHECKS);
      const sections = groupSetupChecks(checks);

      expect(checks.map((check) => check.id)).toEqual(['git', 'dotnet', 'node', 'cache', 'csharp-extractor', 'typescript-extractor']);
      expect(countMissingChecks(checks)).toBe(1);
      expect(sections.map((section) => [section.kind, section.checks.map((check) => check.id)])).toEqual([
        ['core', ['git', 'cache']],
        ['languages', ['dotnet', 'node', 'csharp-extractor', 'typescript-extractor']],
      ]);
    });

    it('側欄寫 git 2.43.0、TypeScript 用 Node 22.12.0，C# 寫找不到 dotnet', () => {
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
  });

  describe('規則：拿不到環境清單時，什麼都不列', () => {
    it('伺服器回空的內容，清單是空的', () => {
      expect(parseSetupChecks('{}')).toEqual([]);
    });
  });
});
