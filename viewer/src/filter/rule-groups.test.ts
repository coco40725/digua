import { describe, expect, it } from 'vitest';
import { filterRuleGroups, groupRules } from './rule-groups';

const NOTE = '（main.tsx 可以 import 任何一層）';
const LAYERS = ['lib', 'hooks', 'model', 'api', 'chat'].map((layer) => ({ name: `layer-${layer}`, note: `${layer} 不 import 上層${NOTE}` }));
const FORMS = ['page', 'hooks', 'paper', 'model', 'service', 'sections'].map((part) => ({ name: `form-${part}`, note: `${part} 只吃 props` }));
const SINGLES = [{ name: 'charts-only', note: '圖表只用一套' }, { name: 'no-react', note: '不碰 React' }, { name: 'no-store', note: '不讀 store' }];

describe('規則依名稱開頭分組', () => {
  it('條數多的組在前，只有一條的和 no- 開頭的放最後一組', () => {
    expect(groupRules([...LAYERS, ...FORMS, ...SINGLES]).map((group) => [group.name, group.ruleRows.length])).toEqual([['form', 6], ['layer', 5], ['', 3]]);
  });

  it('整組結尾都一樣的括號說明只寫一次', () => {
    const layer = groupRules([...LAYERS, ...FORMS, ...SINGLES]).find((group) => group.name === 'layer');

    expect(layer?.sharedNote).toBe('main.tsx 可以 import 任何一層');
    expect(layer?.ruleRows[0]).toEqual({ names: ['layer-lib'], note: 'lib 不 import 上層' });
  });

  it('十二條以內不分組', () => {
    expect(groupRules(LAYERS).map((group) => group.name)).toEqual(['']);
    expect(groupRules([])).toEqual([]);
  });

  it('搜尋比對名稱和說明，沒有符合的組不列', () => {
    const groups = groupRules([...LAYERS, ...FORMS, ...SINGLES]);

    expect(filterRuleGroups(groups, 'react').flatMap((group) => group.ruleRows.map((row) => row.names[0]))).toEqual(['no-react']);
    expect(filterRuleGroups(groups, ' ')).toHaveLength(3);
  });
});
