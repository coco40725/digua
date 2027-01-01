import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, type CardModel, type CardRow } from '../view-data/card-model';
import { measureCardWidth, measureTextWidth, readCardWidth } from './card-width';

const row = (label: string, note = '', signature?: string): CardRow => ({ id: label, label, note, tone: 'plain', dimmed: false, signature });

const card = (members: CardRow[], overrides: Partial<CardModel> = {}): CardModel => ({
  id: 'card', kind: 'table', title: 'orders', tag: '資料表', detail: '', region: 'database', members, footer: [],
  changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100, ...overrides,
});

describe('不是規則：計算細節', () => {
  it('寬字（中文、全形符號）比英文字寬', () => {
    expect(measureTextWidth('資料表', 14, 'ui')).toBeGreaterThan(measureTextWidth('abc', 14, 'ui'));
    expect(measureTextWidth('／', 14, 'ui')).toBeGreaterThan(measureTextWidth('/', 14, 'ui'));
  });

  it('字越多越寬，字級越大越寬', () => {
    expect(measureTextWidth('form_instance_signature', 14, 'ui')).toBeGreaterThan(measureTextWidth('form_instance', 14, 'ui'));
    expect(measureTextWidth('orders', 16, 'ui')).toBeGreaterThan(measureTextWidth('orders', 14, 'ui'));
  });

  it('內容放得下時維持最小寬度', () => {
    expect(measureCardWidth(card([row('orders', 'SELECT')]))).toBe(CARD_WIDTH);
  });

  it('排版時記下的寬度優先', () => {
    expect(readCardWidth(card([], { width: 512 }))).toBe(512);
    expect(readCardWidth(card([]))).toBe(CARD_WIDTH);
  });
});
