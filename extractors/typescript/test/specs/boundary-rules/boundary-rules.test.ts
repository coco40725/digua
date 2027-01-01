import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { BoundaryRuleEntry } from '../../../src/snapshot/snapshot-model.ts';
import { extractInlineProject } from '../../inline-snapshot.ts';

const CONFIG = `
const UI = '^src/ui/';
const forbid = (name, from, to) => ({ name, severity: 'error', from, to });

module.exports = {
  forbidden: [
    forbid('ui-not-data', { path: UI }, { path: '^src/data/' }),
    forbid('model-only-lib', { path: '^src/model/' }, { path: '^src/', pathNot: ['^src/model/', '^src/lib/'] }),
    forbid('features-separate', { path: '^src/features/([^/]+)/' }, { path: '^src/features/', pathNot: '^src/features/$1/' }),
    forbid('no-circular', {}, { circular: true }),
    { name: 'switched-off', severity: 'off', from: {}, to: { path: '^src/' } },
  ],
};
`;

const SOURCES = {
  'src/ui/Button.ts': `import { store } from '../data/store.ts';\nimport { format } from '../lib/format.ts';\nexport const Button = () => format(store);\n`,
  'src/data/store.ts': `export const store = 1;\n`,
  'src/lib/format.ts': `export const format = (value: number) => String(value);\n`,
  'src/model/order.ts': `import { format } from '../lib/format.ts';\nimport { Button } from '../ui/Button.ts';\nexport const order = () => [format(1), Button()];\n`,
  'src/features/a/x.ts': `import { y } from '../b/y.ts';\nimport { z } from './z.ts';\nexport const x = () => y + z;\n`,
  'src/features/a/z.ts': `export const z = 1;\n`,
  'src/features/b/y.ts': `export const y = 1;\n`,
};

const SNAPSHOT = extractInlineProject({ '.dependency-cruiser.cjs': CONFIG, ...SOURCES });
const CONFIG_ENTRY = SNAPSHOT.boundary_configs?.[0];

function findRule(name: string): BoundaryRuleEntry | undefined {
  return CONFIG_ENTRY?.rules.find((rule) => rule.name === name);
}

function describeChecks(name: string): string[] {
  return (findRule(name)?.checks ?? []).map((check) => `${check.from} -> ${check.to}${check.violation ? ' violation' : ''}`).sort();
}

describe('功能：相依規則', () => {
  describe('規則：讀得懂前端的 dependency-cruiser 規則，讀不懂或關掉的列為略過', () => {
    test('設定用常數和函式組出來，照樣讀得到；查循環的和關掉的列為略過', () => {
      assert.equal(CONFIG_ENTRY?.status, 'read');
      assert.deepEqual(CONFIG_ENTRY?.skipped_rules, ['no-circular', 'switched-off']);
    });
  });

  describe('規則：每條規則只檢查它管得到的 import，違反的會標出來', () => {
    test('畫面不能用資料層，只檢查到按鈕用了資料層，標成違反；用工具函式的那條不管', () => {
      assert.deepEqual(describeChecks('ui-not-data'), ['src/ui/Button.ts -> src/data/store.ts violation']);
    });

    test('模型層可以用工具函式，算有檢查；用畫面標成違反', () => {
      assert.deepEqual(describeChecks('model-only-lib'), ['src/model/order.ts -> src/lib/format.ts', 'src/model/order.ts -> src/ui/Button.ts violation']);
    });

    test('功能之間不能互用，同一個功能裡的可以，用到別的功能標成違反', () => {
      assert.deepEqual(describeChecks('features-separate'), ['src/features/a/x.ts -> src/features/a/z.ts', 'src/features/a/x.ts -> src/features/b/y.ts violation']);
    });
  });

  describe('規則：前端的規則檔讀不了時會標出來，沒有規則檔就不列', () => {
    test('規則檔要載入別的檔案，標成讀不了，不列任何規則', () => {
      const snapshot = extractInlineProject({ '.dependency-cruiser.cjs': `const fs = require('fs');\nmodule.exports = { forbidden: [] };\n`, ...SOURCES });

      assert.equal(snapshot.boundary_configs?.[0]?.status, 'unreadable');
      assert.deepEqual(snapshot.boundary_configs?.[0]?.rules, []);
    });

    test('沒有規則檔的專案，不會出現規則', () => {
      assert.equal(extractInlineProject(SOURCES).boundary_configs, undefined);
    });
  });
});
