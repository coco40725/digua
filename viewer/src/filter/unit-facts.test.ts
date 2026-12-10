import { describe, expect, it } from 'vitest';
import { describeKindSummary, formatUnitName, hasUnitFacts } from './unit-facts';

describe('describeKindSummary', () => {
  it('寫出每種卡的張數，多的在前面', () => {
    expect(describeKindSummary({ kinds: { function: 1, component: 10, hook: 8 } })).toBe('10 component · 8 hook · 1 function');
  });

  it('張數一樣時照固定的種類順序，不照物件裡的順序', () => {
    expect(describeKindSummary({ kinds: { interface: 2, class: 2 } })).toBe('2 class · 2 interface');
  });

  it('沒有種類就是空字串', () => {
    expect(describeKindSummary({})).toBe('');
  });
});

describe('formatUnitName', () => {
  it('資料夾後面加斜線，跟外面同名的單元分得開', () => {
    expect(formatUnitName({ kind: 'folder', name: 'hooks' })).toBe('hooks/');
  });

  it('namespace 和類別照原樣', () => {
    expect(formatUnitName({ kind: 'namespace', name: 'Legacy' })).toBe('Legacy');
    expect(formatUnitName({ kind: 'class', name: 'Page.tsx' })).toBe('Page.tsx');
  });
});

describe('hasUnitFacts', () => {
  it('只要有一張卡有種類就要多留一行', () => {
    expect(hasUnitFacts([{}, { kinds: { record: 1 } }])).toBe(true);
    expect(hasUnitFacts([{}, { kinds: {} }])).toBe(false);
  });
});
