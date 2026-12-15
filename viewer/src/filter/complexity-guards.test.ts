import { describe, expect, it } from 'vitest';
import type { ComplexityRule } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { buildComplexityCheck } from './complexity-guards';

const FRONTEND_PROJECT = { path: 'frontend/tsconfig.json', status: 'analyzed' };
const BACKEND_PROJECT = { path: 'backend/Ims.Api/Ims.Api.csproj', assembly: 'Ims.Api', status: 'analyzed' };

function createReport(complexityRules: ComplexityRule[], projects = [FRONTEND_PROJECT, BACKEND_PROJECT]): ViewData {
  return {
    version: 1,
    base: 'a',
    head: 'b',
    coverage: { projects, unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], complexity_rules: complexityRules },
    nodes: [],
    cards: [],
    changes: [],
    tables: [],
    review: { changes: [], units: [] },
  };
}

const COGNITIVE: ComplexityRule = { region: 'frontend', tool: 'oxlint', config: 'frontend/.oxlintrc.json', rule: 'sonarjs/cognitive-complexity', metric: 'cognitive', severity: 'error', threshold: 15 };
const TSX_LINES: ComplexityRule = { region: 'frontend', tool: 'oxlint', config: 'frontend/.oxlintrc.json', rule: 'max-lines-per-function', metric: 'function_lines', severity: 'error', threshold: 80, files: ['**/*.tsx'] };
const TESTS_OFF: ComplexityRule = { region: 'frontend', tool: 'oxlint', config: 'frontend/.oxlintrc.json', rule: 'sonarjs/cognitive-complexity', metric: 'cognitive', severity: 'off', files: ['**/*.test.ts', 'scripts/**'] };
const BACKEND_CYCLOMATIC: ComplexityRule = { region: 'backend', tool: '.editorconfig', config: 'backend/.editorconfig', rule: 'CA1502', metric: 'cyclomatic', severity: 'warn', threshold: 25, default_threshold: true };

describe('buildComplexityCheck', () => {
  it('前端有設、後端沒有時標成注意，摘要分前後端寫，沒有設定的那一區排最前面寫原因', () => {
    const check = buildComplexityCheck(createReport([COGNITIVE, TSX_LINES, TESTS_OFF]));

    expect(check.status).toBe('warn');
    expect(check.summary).toBe('前端 2 條規則；後端沒有設定');
    expect(check.sourceGroups.map((group) => [group.title, group.subtitle, group.missingHint !== undefined])).toEqual([['後端', '沒有設定', true], ['前端', '1 份來源 · 2 條規則', false]]);
  });

  it('每條規則寫出量什麼、門檻、會不會擋下，另外設的路徑和關掉的路徑也寫出來', () => {
    const check = buildComplexityCheck(createReport([COGNITIVE, TSX_LINES, TESTS_OFF, BACKEND_CYCLOMATIC]));

    expect(check.sources.flatMap((source) => source.rules ?? [])).toEqual([
      '認知複雜度（sonarjs/cognitive-complexity）上限 15，超過就擋下',
      '函式行數（max-lines-per-function）上限 80，超過就擋下，只套用在 **/*.tsx',
      '認知複雜度（sonarjs/cognitive-complexity）在 **/*.test.ts, scripts/** 關掉',
      '圈複雜度（CA1502）上限 25（工具預設），超過只警告',
    ]);
  });

  it('只有前端專案時不列後端沒有設定', () => {
    const check = buildComplexityCheck(createReport([COGNITIVE], [FRONTEND_PROJECT]));

    expect(check.sourceGroups.map((group) => group.title)).toEqual(['前端']);
  });

  it('有程式的每一區都有設才算過關，只有前端專案時不看後端', () => {
    expect(buildComplexityCheck(createReport([COGNITIVE, BACKEND_CYCLOMATIC])).status).toBe('pass');
    expect(buildComplexityCheck(createReport([COGNITIVE], [FRONTEND_PROJECT])).status).toBe('pass');
  });

  it('沒有規則，或只有關掉的規則，都算沒有覆蓋', () => {
    expect(buildComplexityCheck(createReport([])).status).toBe('uncovered');
    expect(buildComplexityCheck(createReport([TESTS_OFF])).status).toBe('uncovered');
    expect(buildComplexityCheck(createReport([])).summary).toBe('沒有找到複雜度規則');
  });
});
