import { describe, expect, it } from 'vitest';
import type { ComplexityRule } from '../view-data/architecture';
import { buildComplexitySheets } from './complexity-sheet';

const CONFIG = { region: 'frontend', tool: 'eslint', config: 'frontend/eslint.config.js' } as const;
const EXEMPT = ['**/*.test.ts', 'scripts/**'];

const RULES: ComplexityRule[] = [
  { ...CONFIG, rule: 'sonarjs/cognitive-complexity', metric: 'cognitive', severity: 'error', threshold: 15 },
  { ...CONFIG, rule: 'max-lines-per-function', metric: 'function_lines', severity: 'error', threshold: 80, files: ['**/*.tsx'] },
  { ...CONFIG, rule: 'max-lines-per-function', metric: 'function_lines', severity: 'error', threshold: 50 },
  { ...CONFIG, rule: 'max-lines', metric: 'file_lines', severity: 'warn', threshold: 300, default_threshold: true },
  { ...CONFIG, rule: 'sonarjs/cognitive-complexity', metric: 'cognitive', severity: 'off', files: EXEMPT },
  { ...CONFIG, rule: 'max-lines-per-function', metric: 'function_lines', severity: 'off', files: EXEMPT },
  { ...CONFIG, rule: 'max-lines-per-function', metric: 'function_lines', severity: 'off', files: ['src/guide/**/*.tsx'] },
];

describe('buildComplexitySheets', () => {
  it('同一個指標收成一列，上限帶單位，另外設的路徑放在底下，指標照行數到複雜度排', () => {
    const [sheet] = buildComplexitySheets(RULES);

    expect(sheet?.limitRows.map((row) => [row.metric, row.limit?.value, row.limit?.isDefault, row.scoped.map((scoped) => [scoped.files, scoped.value])])).toEqual([
      ['檔案行數', '300 行', true, []],
      ['函式行數', '50 行', false, [[['**/*.tsx'], '80 行']]],
      ['認知複雜度', '15', false, []],
    ]);
  });

  it('嚴重度全部一樣時整張寫一次，有不一樣的才每列各寫', () => {
    const [mixed] = buildComplexitySheets(RULES);
    const [shared] = buildComplexitySheets(RULES.filter((rule) => rule.severity !== 'warn'));

    expect(mixed?.severity).toBeUndefined();
    expect(shared?.severity).toEqual({ tone: 'block', label: '超過就擋下' });
  });

  it('關掉的規則照路徑合併，一組路徑寫一次；有檢查的指標全部關掉時寫「全部指標」', () => {
    const [sheet] = buildComplexitySheets([...RULES, { ...CONFIG, rule: 'max-lines', metric: 'file_lines', severity: 'off', files: EXEMPT }]);

    expect(sheet?.exemptions).toEqual([
      { files: EXEMPT, metrics: '全部指標' },
      { files: ['src/guide/**/*.tsx'], metrics: '函式行數' },
    ]);
  });
});
