import { describe, expect, it } from 'vitest';
import type { CardModel } from './card-model';
import { findFoldRuns, isFoldable } from './review-folds';

const quiet = (key: string) => !['page', 'changed', 'table'].includes(key) && !key.startsWith('hot');

describe('findFoldRuns', () => {
  it('連續兩個以上沒改動、沒分岔的中間類別收成一段', () => {
    const chains = [['page', 'A', 'B', 'C', 'changed', 'table']];

    expect(findFoldRuns(chains, quiet, 'unit')).toEqual([{ key: 'fold:unit|A', members: ['A', 'B', 'C'] }]);
  });

  it('有改動的類別把一段切開，有分岔的類別不收', () => {
    const chains = [
      ['page', 'A', 'B', 'hot', 'C', 'D', 'E', 'changed'],
      ['page', 'X', 'D', 'E', 'changed'],
    ];

    expect(findFoldRuns(chains, quiet, 'unit')).toEqual([{ key: 'fold:unit|A', members: ['A', 'B'] }]);
  });

  it('只有 1 個時不收', () => {
    expect(findFoldRuns([['page', 'A', 'changed', 'B', 'table']], quiet, 'unit')).toEqual([]);
  });

  it('路徑上的一段跟兩兩相連的線重疊時，只收成一張卡', () => {
    const chains = [['A', 'B'], ['B', 'C'], ['page', 'A', 'B', 'C', 'D', 'changed'], ['C', 'D']];

    expect(findFoldRuns(chains, quiet, 'unit')).toEqual([{ key: 'fold:unit|A', members: ['A', 'B', 'C', 'D'] }]);
  });

  it('不跨區：前端和後端的中間類別各自收', () => {
    const regions: Record<string, string> = { A: 'frontend', B: 'frontend', C: 'backend', D: 'backend', E: 'backend' };
    const chains = [['page', 'A', 'B', 'C', 'D', 'E', 'changed']];

    expect(findFoldRuns(chains, quiet, 'unit', (key) => regions[key] ?? '').map((run) => run.members)).toEqual([['C', 'D', 'E'], ['A', 'B']]);
  });

  it('同一段出現在好幾條路徑裡只算一次', () => {
    const chains = [['page', 'A', 'B', 'changed'], ['page', 'A', 'B', 'changed']];

    expect(findFoldRuns(chains, quiet, 'unit')).toHaveLength(1);
  });
});

describe('isFoldable', () => {
  const card = (overrides: Partial<CardModel>): CardModel => ({
    id: 'class:A', kind: 'class', title: 'A', tag: '類別', detail: '', region: 'backend', members: [], footer: [], changed: false, dimmed: false,
    dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100, ...overrides,
  });

  it('有改動、有入口（API 路由）的類別，和資料表、外部服務都不收', () => {
    expect(isFoldable(card({}))).toBe(true);
    expect(isFoldable(card({ changed: true }))).toBe(false);
    expect(isFoldable(card({ members: [{ id: 'A#Update', label: 'Update', note: 'PUT /orders/{id}', tone: 'plain', dimmed: false }] }))).toBe(false);
    expect(isFoldable(card({ kind: 'table', region: 'database' }))).toBe(false);
  });
});
