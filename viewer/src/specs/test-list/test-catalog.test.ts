import { describe, expect, it } from 'vitest';
import type { TestCase } from '../../view-data/view-data';
import { buildTestCatalog, type TestFeature } from '../../filter/test-catalog';

function createCase(overrides: Partial<TestCase>): TestCase {
  return { id: 'cs:Shop.Tests:M:Shop.CartTests.A', groups: ['CartTests'], name: 'A', tags: [], level: 'unit', location: { path: 'Shop.Tests/CartTests.cs', start_line: 1, end_line: 2 }, ...overrides };
}

function createTagged(names: [string, string], values: [string, string], name = '例子'): TestCase {
  return createCase({ id: `cs:Shop.Tests:M:${values.join('.')}.${name}`, name, tags: [{ name: names[0], value: values[0] }, { name: names[1], value: values[1] }] });
}

const describeTree = (features: readonly TestFeature[]) => features.map((feature) => [feature.area, feature.name, feature.rules.map((rule) => [rule.name, rule.examples.map((example) => example.name)])]);

describe('功能：測試清單', () => {
  describe('規則：不管標籤叫什麼名字，都認得出哪個是功能、哪個是規則', () => {
    it('標籤叫 `Behaviour`、`Epic`，順序也反過來：照樣排成「交班」「接班」兩個功能和底下的規則', () => {
      const rules: [string, string][] = [['交班', '簽名之後才能交班'], ['交班', '缺一格就不能交班'], ['接班', '前一班交班後才能接班']];
      const { ruled, plain } = buildTestCatalog(rules.map(([feature, rule]) => createTagged(['Behaviour', 'Epic'], [rule, feature])));

      expect(describeTree(ruled)).toEqual([['交班', '交班', [['簽名之後才能交班', ['例子']], ['缺一格就不能交班', ['例子']]]], ['接班', '接班', [['前一班交班後才能接班', ['例子']]]]]);
      expect(plain).toEqual([]);
    });

    it('30 個測試的標題剛好都有冒號，只有一個寫「功能：」「規則：」：找得出功能「交班」', () => {
      const oneOffs = Array.from({ length: 30 }, (_, index) => createCase({ id: 'ts:web/b.test.ts:(test)x', groups: [`零件${index}：說明文字很長很長`, `情境${index}：另一段說明文字`] }));
      const ruled = createCase({ id: 'ts:web/a.test.ts:(test)x', groups: ['功能：交班', '規則：缺一格就不能交班'] });

      expect(buildTestCatalog([...oneOffs, ruled, ruled]).ruled.map((feature) => feature.title)).toEqual(['交班']);
    });

    it('`Category` 是 `Slow`、`Owner` 是 `TeamA` 這種短短的分類，不當成規則', () => {
      const { ruled, plain } = buildTestCatalog([createTagged(['Category', 'Owner'], ['Slow', 'TeamA']), createTagged(['Category', 'Owner'], ['Fast', 'TeamB'])]);

      expect(ruled).toEqual([]);
      expect(plain).toHaveLength(1);
    });
  });

  describe('規則：前後端寫同一個功能的測試列在一起，看得出是哪一邊', () => {
    it('後端的標籤和前端的標題都寫「紀錄／交班」：排在同一個功能，同一條規則前後端各列一次', () => {
      const rule = '缺一格就不能交班';
      const frontend = createCase({ id: 'ts:web/a.test.ts:(test)x', groups: ['功能：紀錄／交班', `規則：${rule}`], name: '提示缺哪一格' });
      const { ruled } = buildTestCatalog([createTagged(['Feature', 'Rule'], ['紀錄／交班', rule]), frontend]);

      expect(describeTree(ruled)).toEqual([['紀錄', '交班', [[rule, ['例子']], [rule, ['提示缺哪一格']]]]]);
      expect(ruled[0]?.rules.map((entry) => entry.examples[0]?.side)).toEqual(['backend', 'frontend']);
    });

    it('操作瀏覽器的測試：標成「前後端一起」', () => {
      expect(buildTestCatalog([createCase({ level: 'e2e' })]).plain[0]?.rules[0]?.examples[0]?.side).toBe('both');
    });
  });

  describe('規則：沒寫規則的測試照專案自己的結構排，保留原本的名稱', () => {
    it('C# 的 `Load_GeoTargetsNotProvided_ReturnEmpty`：排在 `CartTests` 的 `Load` 底下', () => {
      const { plain } = buildTestCatalog([createCase({ name: 'Load_GeoTargetsNotProvided_ReturnEmpty' }), createCase({ name: 'StartsEmpty' })]);

      expect(describeTree(plain)).toEqual([['Shop.Tests', 'CartTests', [['Load', ['GeoTargetsNotProvided_ReturnEmpty']], ['', ['StartsEmpty']]]]]);
    });

    it('前端的測試照資料夾、外層標題、內層標題排；沒有標題的用檔名', () => {
      const base = { id: 'ts:web/src/cart/a.test.ts:(test)x', location: { path: 'web/src/cart/a.test.ts', start_line: 1, end_line: 1 } };
      const { plain } = buildTestCatalog([createCase({ ...base, groups: ['購物車', '折扣'], name: '滿千折百' }), createCase({ ...base, groups: [], name: '單獨一個' })]);

      expect(describeTree(plain)).toEqual([['web/src/cart', '購物車', [['折扣', ['滿千折百']]]], ['web/src/cart', 'a.test.ts', [['', ['單獨一個']]]]]);
    });
  });
});
