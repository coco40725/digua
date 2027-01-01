import { describe, expect, it } from 'vitest';
import type { ComplexityRule, GuardSource, UnusedImportRule } from '../../view-data/architecture';
import type { ViewData } from '../../view-data/view-data';
import { buildCodeRules } from '../../filter/code-rules';

const FRONTEND = { path: 'web/tsconfig.json', status: 'analyzed' };
const BACKEND = { path: 'src/Api/Api.csproj', assembly: 'Api', status: 'analyzed' };
const ESLINT: GuardSource = { kind: 'framework_guard', tool: 'eslint', path: 'web/eslint.config.js', rules: ['react-hooks'] };
const OXLINT = { region: 'frontend', tool: 'oxlint', config: 'web/.oxlintrc.json' } as const;
const COGNITIVE: ComplexityRule = { ...OXLINT, rule: 'sonarjs/cognitive-complexity', metric: 'cognitive', severity: 'error', threshold: 15 };
const LINES: ComplexityRule = { ...OXLINT, rule: 'max-lines-per-function', metric: 'function_lines', severity: 'error', threshold: 50 };
const TSX_LINES: ComplexityRule = { ...LINES, threshold: 80, files: ['**/*.tsx'] };
const TESTS = ['**/*.test.ts', 'scripts/**'];
const CYCLOMATIC: ComplexityRule = { region: 'backend', tool: '.editorconfig', config: '.editorconfig', rule: 'CA1502', metric: 'cyclomatic', severity: 'warn', threshold: 25, default_threshold: true };
const UNUSED: UnusedImportRule = { region: 'frontend', tool: 'eslint', config: 'web/eslint.config.js', rule: '@typescript-eslint/no-unused-vars', severity: 'error', preset: 'tseslint.configs.recommended' };
const KNIP: UnusedImportRule = { region: 'frontend', tool: 'knip', config: 'web/knip.json', rule: 'knip', severity: 'error' };
const IDE: UnusedImportRule = { region: 'backend', tool: '.editorconfig', config: '.editorconfig', rule: 'IDE0005', severity: 'error', enforced_in_build: true };

function build(complexity: ComplexityRule[], unused: UnusedImportRule[], projects = [FRONTEND, BACKEND]) {
  const report: ViewData = {
    version: 1,
    base: 'a',
    head: 'b',
    nodes: [],
    cards: [],
    changes: [],
    tables: [],
    review: { changes: [], units: [] },
    coverage: { projects, unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], guard_sources: [ESLINT], complexity_rules: complexity, unused_import_rules: unused },
  };

  return buildCodeRules(report);
}

const readTable = (rules: ReturnType<typeof build>) => rules.tableRows.map((row) => [row.label, ...row.cells.map((cell) => cell.lines.map((line) => [line.limit, ...line.files, ...line.notes].join(' ')).join('；') || (cell.isGap ? '缺' : ''))]);

describe('功能：程式碼規則', () => {
  describe('規則：一條規則一列，前端、後端並排，寫出上限和另外設的路徑', () => {
    it('函式行數上限 50 行、`**/*.tsx` 另外設 80 行：寫在同一格；後端整區沒設，寫成缺', () => {
      const rules = build([TSX_LINES, LINES, COGNITIVE], [UNUSED]);

      expect(readTable(rules)).toEqual([
        ['函式行數', '50 行；80 行 **/*.tsx', '缺'],
        ['認知複雜度', '15', '缺'],
        ['未使用的 import／using', '擋下 tseslint.configs.recommended 預設開啟', '缺'],
      ]);
      expect(rules.summary).toBe('後端沒找到規則：複雜度、未使用 using');
      expect(rules.hints.map((hint) => hint.region)).toEqual(['backend']);
    });
  });

  describe('規則：前端、後端有程式就要有規則，缺哪一種、在哪一邊都寫出來', () => {
    it('前後端都有設，C# 的 build 也會擋：不標「注意」，也不給建議', () => {
      const rules = build([LINES, CYCLOMATIC], [UNUSED, { ...IDE, documentation_file: true }]);

      expect(rules.needsAttention).toBe(false);
      expect(rules.hints).toEqual([]);
      expect(rules.regions.map((region) => region.severityNote)).toEqual(['前端超過任一條上限都會擋下。', '後端超過上限只警告。']);
    });

    it('`IDE0005` 有設，但 build 不會擋：標「注意」，只提示還沒開的 `GenerateDocumentationFile`', () => {
      const rules = build([LINES, CYCLOMATIC], [UNUSED, IDE]);

      expect(rules.summary).toBe('後端的 IDE0005 只在 IDE 顯示，build 不會擋');
      expect(rules.hints[0]?.ruleRows.map((row) => row.names)).toEqual([['GenerateDocumentationFile']]);
    });

    it('規則只剩關掉的：算沒有設；關掉的路徑合在一起寫成不檢查的路徑', () => {
      const off = [COGNITIVE, LINES].map((rule) => ({ ...rule, severity: 'off' as const, files: TESTS }));
      const rules = build([COGNITIVE, LINES, ...off], [UNUSED], [FRONTEND]);

      expect(rules.regions[0]?.exemptions).toEqual([{ names: TESTS, note: '全部複雜度規則' }]);
      expect(build(off, [UNUSED], [FRONTEND]).summary).toBe('前端沒找到規則：複雜度');
    });

    it('前端只有 knip：算沒有設；`knip.json` 照樣列出來，註明它不看檔案裡的 import', () => {
      const rules = build([LINES], [KNIP], [FRONTEND]);

      expect(rules.summary).toBe('前端沒找到規則：未使用 import');
      expect(rules.regions[0]?.configs).toContainEqual({ names: ['web/knip.json'], note: '找沒用到的檔案、export、套件，不看檔案裡的 import' });
    });
  });
});
