import { describe, expect, it } from 'vitest';
import type { TestExample, TestFeature } from '../../filter/test-catalog';
import { filterTestFeatures, listShownExamples, splitMatches } from '../../filter/test-search';

const createExample = (name: string, overrides: Partial<TestExample> = {}): TestExample => ({ id: name, name, level: 'unit', side: 'backend', skipped: false, ...overrides });

const FEATURE: TestFeature = {
  key: 'handoff',
  area: '紀錄',
  name: '交班',
  title: '紀錄／交班',
  rules: [
    { key: 'signed', name: '簽名之後才能交班', examples: [createExample('沒簽名：擋下'), createExample('簽了：交得出去'), createExample('改了代號：要重簽', { level: 'integration' })] },
    { key: 'late', name: '超過時間會自動交班', examples: [createExample('隔天才開', { side: 'frontend' })] },
  ],
};
const [SIGNED] = FEATURE.rules;

const listRuleKeys = (query: string, filter = {}) => filterTestFeatures([FEATURE], { query, ...filter }).flatMap((feature) => feature.rules.map((rule) => rule.key));
const listNames = (options: { query?: string; isOpen?: boolean; selectedId?: string }) => (SIGNED === undefined ? [] : listShownExamples(SIGNED, { query: '', isOpen: false, ...options }).map((example) => example.name));

describe('功能：測試清單', () => {
  describe('規則：搜尋的每個詞都要找得到，寫在功能、規則或例子裡都可以', () => {
    it('搜尋「交班 重簽」：功能有「交班」、例子有「重簽」，留下那條規則；「重簽 隔天」分在兩條規則，就找不到', () => {
      expect(listRuleKeys('交班 重簽')).toEqual(['signed']);
      expect(listRuleKeys('重簽 隔天')).toEqual([]);
      expect(listRuleKeys('')).toEqual(['signed', 'late']);
    });
  });

  describe('規則：可以只看前端或後端，也可以只看其中一種測試', () => {
    it('只看前端，留下有前端測試的規則；只看整合，只留整合的例子', () => {
      expect(listRuleKeys('', { side: 'frontend' })).toEqual(['late']);
      expect(filterTestFeatures([FEATURE], { query: '', level: 'integration' })[0]?.rules[0]?.examples.map((example) => example.name)).toEqual(['改了代號：要重簽']);
    });
  });

  describe('規則：一條規則先列 2 個例子，符合搜尋的和正在看的一定列出來', () => {
    it('有 3 個例子的規則先列 2 個，展開就全列', () => {
      expect(listNames({})).toEqual(['沒簽名：擋下', '簽了：交得出去']);
      expect(listNames({ isOpen: true })).toHaveLength(3);
    });

    it('第 3 個例子符合搜尋，或正在看它：不展開也列出來', () => {
      expect(listNames({ query: '重簽' })).toContain('改了代號：要重簽');
      expect(listNames({ selectedId: '改了代號：要重簽' })).toContain('改了代號：要重簽');
    });
  });

  describe('規則：符合搜尋的字會標出來，不分大小寫', () => {
    it('搜尋「load (a)」：`Load`、`(A)`、`load` 都標出來，括號當一般文字；沒打字就不標', () => {
      expect(splitMatches('Load (A) and load', 'load (a)').filter((part) => part.isMatch).map((part) => part.text)).toEqual(['Load', '(A)', 'load']);
      expect(splitMatches('交班', '')).toEqual([{ text: '交班', isMatch: false }]);
    });
  });
});
