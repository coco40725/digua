import { describe, expect, it } from 'vitest';
import { filterRuleGroups, groupRules } from '../../filter/rule-groups';

const NOTE = '（main.tsx 可以 import 任何一層）';
const LAYERS = ['lib', 'hooks', 'model', 'api', 'chat'].map((layer) => ({ name: `layer-${layer}`, note: `${layer} 不 import 上層${NOTE}` }));
const FORMS = ['page', 'hooks', 'paper', 'model', 'service', 'sections'].map((part) => ({ name: `form-${part}`, note: `${part} 只吃 props` }));
const SINGLES = [{ name: 'charts-only', note: '圖表只用一套' }, { name: 'no-react', note: '不碰 React' }, { name: 'no-store', note: '不讀 store' }];

describe('功能：相依規則', () => {
  describe('規則：規則太多時照名稱開頭分組，可以搜尋', () => {
    it('`form-` 六條、`layer-` 五條各一組，多的排前面；只有一條的和 `no-` 開頭的放最後一組', () => {
      expect(groupRules([...LAYERS, ...FORMS, ...SINGLES]).map((group) => [group.name, group.ruleRows.length])).toEqual([['form', 6], ['layer', 5], ['', 3]]);
    });

    it('整組每一條結尾都有同一段括號說明：只寫一次', () => {
      const layer = groupRules([...LAYERS, ...FORMS, ...SINGLES]).find((group) => group.name === 'layer');

      expect(layer?.sharedNote).toBe('main.tsx 可以 import 任何一層');
      expect(layer?.ruleRows[0]).toEqual({ names: ['layer-lib'], note: 'lib 不 import 上層' });
    });

    it('只有五條規則：不分組', () => {
      expect(groupRules(LAYERS).map((group) => group.name)).toEqual(['']);
      expect(groupRules([])).toEqual([]);
    });

    it('打 `react`：只列出 `no-react`，沒有符合的組不列', () => {
      const groups = groupRules([...LAYERS, ...FORMS, ...SINGLES]);

      expect(filterRuleGroups(groups, 'react').flatMap((group) => group.ruleRows.map((row) => row.names[0]))).toEqual(['no-react']);
      expect(filterRuleGroups(groups, ' ')).toHaveLength(3);
    });
  });
});
