import { describe, expect, it } from 'vitest';
import type { DependencyUnit } from '../view-data/architecture';
import { countWrappedLines } from './card-width';
import { measureUnitsExtraHeight } from './unit-card-text';

const unit = (name: string, overrides: Partial<DependencyUnit> = {}): DependencyUnit => ({ id: `backend:${name}`, name, kind: 'folder', region: 'backend', class_count: 4, ...overrides }) as DependencyUnit;

describe('不是規則：計算細節', () => {
  it('在駝峰、斜線、空白折行，一段放不下時再往下算', () => {
    expect(countWrappedLines('Orders', 200, 16, 'ui')).toBe(1);
    expect(countWrappedLines('FormInstanceAggregateRevisionHistory', 120, 16, 'ui')).toBeGreaterThan(1);
    expect(countWrappedLines('10 component · 8 hook · 1 function', 80, 11, 'code')).toBeGreaterThan(1);
  });

  it('名字短的一層不加高', () => {
    expect(measureUnitsExtraHeight([{ unit: unit('Auth') }], true)).toBe(0);
  });
});
