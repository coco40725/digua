import { describe, expect, it } from 'vitest';
import { describeKindSummary, formatUnitName } from '../../filter/unit-facts';

describe('功能：相依地圖', () => {
  describe('規則：資料夾卡寫出裡面有哪些種類、各幾張', () => {
    it('種類照數量排，多的在前', () => {
      expect(describeKindSummary({ kinds: { function: 1, component: 10, hook: 8 } })).toBe('10 component · 8 hook · 1 function');
    });

    it('數量一樣時順序固定', () => {
      expect(describeKindSummary({ kinds: { interface: 2, class: 2 } })).toBe('2 class · 2 interface');
    });

    it('沒有種類就不寫', () => {
      expect(describeKindSummary({})).toBe('');
    });

    it('資料夾名字後面加斜線，跟外面同名的單元分得開', () => {
      expect(formatUnitName({ kind: 'folder', name: 'hooks' })).toBe('hooks/');
    });

    it('namespace 和類別不加斜線', () => {
      expect(formatUnitName({ kind: 'namespace', name: 'Legacy' })).toBe('Legacy');
      expect(formatUnitName({ kind: 'class', name: 'Page.tsx' })).toBe('Page.tsx');
    });
  });
});
