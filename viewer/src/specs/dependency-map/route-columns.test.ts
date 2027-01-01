import { describe, expect, it } from 'vitest';
import { formatTypeName } from '../../view-data/type-names';

describe('功能：相依地圖', () => {
  describe('規則：泛型類別寫出型別參數，跟同名的一般類別分得開', () => {
    it('`FacebookAdMapping` 有一個型別參數，寫成 `FacebookAdMapping<T>`；兩個寫成 `Cache<T1, T2>`', () => {
      expect(formatTypeName('FacebookAdMapping`1')).toBe('FacebookAdMapping<T>');
      expect(formatTypeName('Cache`2')).toBe('Cache<T1, T2>');
      expect(formatTypeName('Mapping')).toBe('Mapping');
    });
  });
});
