import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import testSpecs from './test-specs.js';

const SEARCH_SPEC = 'viewer/src/specs/search.test.ts';
const wrap = (feature, rule, example) => `describe('${feature}', () => { describe('${rule}', () => { it('${example}', () => {}); }); });`;
const countProblems = (code, path = SEARCH_SPEC) => new Linter({ cwd: '/' }).verify(code, [{ files: ['**/*.ts'], plugins: { digua: testSpecs }, rules: { 'digua/test-specs': 'error' } }], { filename: `/repo/${path}` }).length;

describe('不是規則：結構防線', () => {
  it('寫明功能、規則和例子就放行', () => {
    expect(countProblems(wrap('功能：搜尋', '規則：打開頭就找得到', '打 rep 找得到報告'))).toBe(0);
  });

  it.each([
    ['沒有外層 describe', "it('打 rep 找得到報告', () => {});"],
    ['只有功能沒有規則', "describe('功能：搜尋', () => { it('打 rep 找得到報告', () => {}); });"],
    ['功能不在清單', wrap('功能：找東西', '規則：打開頭也算', '打 rep 找得到報告')],
    ['規則不是中文', wrap('功能：搜尋', '規則：prefix match', '打 rep 找得到報告')],
    ['例子不是中文', wrap('功能：搜尋', '規則：打開頭就找得到', 'finds the report')],
    ['例子句尾有句號', wrap('功能：搜尋', '規則：打開頭就找得到', '打 rep 找得到報告。')],
    ['it.each 也要檢查', "it.each([1])('數字 %s', () => {});"],
    ['不是規則的類別寫錯', "describe('不是規則：其他', () => { it('加總', () => {}); });"],
  ])('%s：擋下來', (_, code) => {
    expect(countProblems(code)).toBe(1);
  });

  it('計算細節、格式契約、結構防線不用寫規則', () => {
    for (const kind of ['計算細節', '格式契約', '結構防線']) expect(countProblems(`describe('不是規則：${kind}', () => { it('adds', () => {}); });`, 'viewer/src/layout/sum.test.ts')).toBe(0);
  });

  it('規則測試放錯資料夾會擋，e2e 可以留在原處', () => {
    const code = wrap('功能：搜尋', '規則：打開頭就找得到', '打 rep 找得到報告');

    expect(countProblems(code, 'viewer/src/filter/search.test.ts')).toBe(1);
    expect(countProblems(code.replaceAll('describe(', 'test.describe(').replace('it(', 'test('), 'viewer/e2e/search.e2e.ts')).toBe(0);
  });

  it('同一條規則掛在兩個功能底下會擋', () => {
    expect(countProblems(wrap('功能：循環相依', '規則：只屬於一個功能', '互相用到'), 'viewer/src/specs/cycles.test.ts')).toBe(0);
    expect(countProblems(wrap('功能：搜尋', '規則：只屬於一個功能', '互相用到'))).toBe(1);
  });
});
