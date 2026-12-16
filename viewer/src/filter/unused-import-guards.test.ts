import { describe, expect, it } from 'vitest';
import type { UnusedImportRule } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { buildUnusedImportCheck } from './unused-import-guards';

const FRONTEND_PROJECT = { path: 'web/tsconfig.json', status: 'analyzed' };
const BACKEND_PROJECT = { path: 'src/Ims.Api/Ims.Api.csproj', assembly: 'Ims.Api', status: 'analyzed' };

function createReport(rules: UnusedImportRule[], projects = [FRONTEND_PROJECT, BACKEND_PROJECT]): ViewData {
  return {
    version: 1,
    base: 'a',
    head: 'b',
    coverage: { projects, unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], unused_import_rules: rules },
    nodes: [],
    cards: [],
    changes: [],
    tables: [],
    review: { changes: [], units: [] },
  };
}

const PRESET: UnusedImportRule = { region: 'frontend', tool: 'eslint', config: 'web/eslint.config.js', rule: '@typescript-eslint/no-unused-vars', severity: 'error', preset: 'tseslint.configs.recommended' };
const TESTS_OFF: UnusedImportRule = { region: 'frontend', tool: 'eslint', config: 'web/eslint.config.js', rule: 'no-unused-vars', severity: 'off', files: ['**/*.test.ts'] };
const KNIP: UnusedImportRule = { region: 'frontend', tool: 'knip', config: 'web/knip.json', rule: 'knip', severity: 'error' };
const IDE_ONLY: UnusedImportRule = { region: 'backend', tool: '.editorconfig', config: '.editorconfig', rule: 'IDE0005', severity: 'warn' };
const NO_DOCUMENTATION: UnusedImportRule = { ...IDE_ONLY, severity: 'error', enforced_in_build: true };
const ENFORCED: UnusedImportRule = { ...IDE_ONLY, severity: 'error', enforced_in_build: true, documentation_file: true };

describe('buildUnusedImportCheck', () => {
  it('前後端都有規則、C# 的 build 也會擋才不標', () => {
    const check = buildUnusedImportCheck(createReport([PRESET, ENFORCED]));

    expect(check.status).toBe('pass');
    expect(check.summary).toBe('前端 1 條規則；後端 1 條規則');
  });

  it('後端沒有設 IDE0005 時標注意，最前面寫後端沒有設定和可以設什麼', () => {
    const check = buildUnusedImportCheck(createReport([PRESET]));

    expect(check.status).toBe('uncovered');
    expect(check.summary).toBe('前端 1 條規則；後端沒有設定');
    expect(check.sourceGroups.map((group) => [group.title, group.subtitle, group.missingHint !== undefined])).toEqual([['後端', '沒有設定', true], ['前端', '1 份來源 · 1 條規則', false]]);
  });

  it('只有 knip 不算前端有設，knip 照樣列出來並寫它不看檔案裡的 import', () => {
    const check = buildUnusedImportCheck(createReport([KNIP], [FRONTEND_PROJECT]));

    expect(check.status).toBe('uncovered');
    expect(check.sources.flatMap((source) => source.rules ?? [])).toEqual(['knip：找沒用到的檔案、export、套件，不看檔案裡的 import']);
  });

  it('IDE0005 有設但 build 不會擋時標注意，另外寫怎麼讓 build 擋', () => {
    const check = buildUnusedImportCheck(createReport([PRESET, NO_DOCUMENTATION]));

    expect(check.status).toBe('warn');
    expect(check.summary).toBe('前端 1 條規則；後端 1 條規則，build 不會擋');
    expect(check.sourceGroups[0]?.subtitle).toBe('build 不會擋');
    expect(check.sourceGroups[0]?.missingHint).toContain('沒開 GenerateDocumentationFile');
  });

  it('每條規則寫出嚴重度、預設組合、關掉的路徑、build 會不會擋', () => {
    const check = buildUnusedImportCheck(createReport([PRESET, TESTS_OFF, NO_DOCUMENTATION]));

    expect(check.sources.flatMap((source) => source.rules ?? [])).toEqual([
      '@typescript-eslint/no-unused-vars：擋下，tseslint.configs.recommended 預設開啟',
      'no-unused-vars：在 **/*.test.ts 關掉',
      'IDE0005：IDE 裡標成錯誤，沒開 GenerateDocumentationFile，build 不會擋',
    ]);
  });

  it('沒有任何規則就寫沒有找到', () => {
    const check = buildUnusedImportCheck(createReport([TESTS_OFF]));

    expect(check.status).toBe('uncovered');
    expect(check.summary).toBe('沒有找到抓未使用 import 的規則');
  });
});
