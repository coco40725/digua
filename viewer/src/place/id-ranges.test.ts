import { describe, expect, it } from 'vitest';
import { decodeIdRanges, encodeIdRanges } from './id-ranges';
import { listNumberedIds } from './numbered-ids';

const numbered = listNumberedIds(['a', 'b', 'c', 'd', 'e', 'f', 'g']);

describe('不是規則：格式契約', () => {
  it('連號的收成一段，不連的分開寫，跟勾的順序無關', () => {
    expect(encodeIdRanges(numbered, ['g', 'b', 'a', 'c', 'e'])).toBe('0-2.4.6');
    expect(encodeIdRanges(numbered, ['沒有這個'])).toBeUndefined();
  });

  it('讀回來是同一組', () => {
    expect(decodeIdRanges(numbered, '0-2.4.6')).toEqual(['a', 'b', 'c', 'e', 'g']);
  });

  it('超出範圍的只取有的，寫壞的略過', () => {
    expect(decodeIdRanges(numbered, '5-999999999999')).toEqual(['f', 'g']);
    expect(decodeIdRanges(numbered, '3-1.x.-2.')).toEqual([]);
  });
});
