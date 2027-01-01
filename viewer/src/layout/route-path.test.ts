import { describe, expect, it } from 'vitest';
import { findRouteMidpoint, measureRouteLength } from './route-path';

describe('不是規則：計算細節', () => {
  it('量出折線的總長，字放在走到一半的那一點', () => {
    const route = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 40 }];

    expect(measureRouteLength(route)).toBe(100);
    expect(findRouteMidpoint(route)).toEqual({ x: 50, y: 0 });
  });
});
