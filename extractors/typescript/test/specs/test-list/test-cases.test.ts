import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { SnapshotDocument, TestCaseEntry } from '../../../src/snapshot/snapshot-model.ts';
import { extractInlineProject } from '../../inline-snapshot.ts';

function listCases(files: Readonly<Record<string, string>>): TestCaseEntry[] {
  const snapshot: SnapshotDocument = extractInlineProject(files);

  return snapshot.test_cases ?? [];
}

function findVerdict(files: Readonly<Record<string, string>>): Pick<TestCaseEntry, 'level' | 'proof'> | undefined {
  const [found] = listCases(files);

  return found === undefined ? undefined : { level: found.level, ...(found.proof === undefined ? {} : { proof: found.proof }) };
}

const PLAIN_CASE = "it('works', () => {});\n";
const RENDER_IMPORT = "import { render } from '@testing-library/react';\n";

describe('功能：測試清單', () => {
  describe('規則：前端的測試照程式裡寫的列出來，帶著外層的標題', () => {
    test('`結帳` 裡的 `折扣` 有一個 `滿千折百`：標題列成「結帳、折扣」，行號是它自己那一行', () => {
      const cases = listCases({ 'src/cart.test.ts': "describe('結帳', () => {\n  describe('折扣', () => {\n    it('滿千折百', () => {});\n  });\n  test('空車', () => {});\n});\n" });

      assert.deepEqual(cases.map((entry) => [entry.groups, entry.name]), [[['結帳', '折扣'], '滿千折百'], [['結帳'], '空車']]);
      assert.equal(cases[0]?.location.start_line, 3);
    });

    test('Playwright 的 `test.describe` 也算外層標題；`test.step` 是步驟，不另外列', () => {
      const cases = listCases({ 'e2e/cart.spec.ts': "import { test } from '@playwright/test';\ntest.describe('結帳', () => {\n  test('付款', async () => {\n    await test.step('填卡號', async () => {});\n  });\n});\n" });

      assert.deepEqual(cases.map((entry) => [entry.groups, entry.name, entry.level]), [[['結帳'], '付款', 'e2e']]);
    });

    test('`it.each` 的「加 %s」和樣板字串「單位 ${unit}」，照程式裡寫的列', () => {
      const cases = listCases({ 'src/a.test.ts': "it.each([1, 2])('加 %s', () => {});\nconst unit = 'kg';\nit(`單位 ${unit}`, () => {});\n" });

      assert.deepEqual(cases.map((entry) => entry.name), ['加 %s', '單位 ${unit}']);
    });

    test('同一個檔有兩個都叫 works 的測試：兩個都列，各有自己的 id', () => {
      const cases = listCases({ 'src/a.test.ts': PLAIN_CASE + PLAIN_CASE });

      assert.equal(new Set(cases.map((entry) => entry.id)).size, 2);
    });
  });

  describe('規則：跳過不跑的前端測試照樣列出來，標成跳過', () => {
    test('`describe.skip` 裡的、`it.todo`、`xit` 都標成跳過；一般的測試不標', () => {
      const cases = listCases({ 'src/a.test.ts': "describe.skip('舊的', () => { it('甲', () => {}); });\nit.todo('乙');\nxit('丙', () => {});\nit('丁', () => {});\n" });

      assert.deepEqual(cases.map((entry) => entry.skipped !== undefined), [true, true, true, false]);
    });
  });

  describe('規則：只有真的測試才列，名字剛好叫 test 的呼叫不算', () => {
    test('物件自己的 `pattern.test()`，和沒有內容的 `test()`：都不列', () => {
      assert.deepEqual(listCases({ 'src/a.test.ts': "const pattern = { test: (text: string) => text };\npattern.test('abc');\ntest('abc');\n" }), []);
    });
  });

  describe('規則：前端測試是單元、整合還是 e2e，看它用到哪些套件', () => {
    test('畫出畫面，再配 `msw` 的假後端：整合，並寫出是經過 `backend.ts` 用到 `msw`', () => {
      const verdict = findVerdict({ 'src/a.test.tsx': `${RENDER_IMPORT}import { backend } from './support/backend.ts';\n${PLAIN_CASE}`, 'src/support/backend.ts': "import { http } from 'msw';\nexport const backend = http;\n" });

      assert.deepEqual(verdict, { level: 'integration', proof: { steps: ['a.test.tsx', 'backend.ts'], target: 'msw' } });
    });

    test('只畫出畫面，或只用 `msw` 攔截請求：都是單元', () => {
      assert.equal(findVerdict({ 'src/a.test.tsx': RENDER_IMPORT + PLAIN_CASE })?.level, 'unit');
      assert.equal(findVerdict({ 'src/a.test.ts': `import { http } from 'msw';\n${PLAIN_CASE}` })?.level, 'unit');
    });

    test('測試用到的 `db.ts` 會連 PostgreSQL，是整合；用 `vi.mock` 換掉就是單元', () => {
      const files = { 'src/db.ts': "import { Client } from 'pg';\nexport const client = Client;\n" };
      const source = `import { client } from './db.ts';\n${PLAIN_CASE}`;

      assert.equal(findVerdict({ ...files, 'src/a.test.ts': source })?.level, 'integration');
      assert.equal(findVerdict({ ...files, 'src/a.test.ts': `vi.mock('./db.ts');\n${source}` })?.level, 'unit');
    });

    test('只引用 `pg` 的型別，不算會連資料庫：單元', () => {
      assert.equal(findVerdict({ 'src/a.test.ts': `import type { Client } from 'pg';\n${PLAIN_CASE}` })?.level, 'unit');
    });
  });
});
