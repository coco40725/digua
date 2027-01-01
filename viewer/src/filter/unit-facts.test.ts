import { describe, expect, it } from 'vitest';
import { hasUnitFacts } from './unit-facts';

describe('不是規則：計算細節', () => {
  it('只要有一張卡有種類就要多留一行', () => {
    expect(hasUnitFacts([{}, { kinds: { record: 1 } }])).toBe(true);
    expect(hasUnitFacts([{}, { kinds: {} }])).toBe(false);
  });
});
