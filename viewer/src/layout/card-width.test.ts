import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, type CardModel, type CardRow } from '../view-data/card-model';
import { measureCardWidth, measureTextWidth, readCardWidth } from './card-width';

const row = (label: string, note = '', signature?: string): CardRow => ({ id: label, label, note, tone: 'plain', dimmed: false, signature });

const card = (members: CardRow[], overrides: Partial<CardModel> = {}): CardModel => ({
  id: 'card', kind: 'table', title: 'orders', tag: '資料表', detail: '', region: 'database', members, footer: [],
  changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100, ...overrides,
});

describe('measureTextWidth', () => {
  it('寬字（中文、全形符號）比英文字寬', () => {
    expect(measureTextWidth('資料表', 14, 'ui')).toBeGreaterThan(measureTextWidth('abc', 14, 'ui'));
    expect(measureTextWidth('／', 14, 'ui')).toBeGreaterThan(measureTextWidth('/', 14, 'ui'));
  });

  it('字越多越寬，字級越大越寬', () => {
    expect(measureTextWidth('form_instance_signature', 14, 'ui')).toBeGreaterThan(measureTextWidth('form_instance', 14, 'ui'));
    expect(measureTextWidth('orders', 16, 'ui')).toBeGreaterThan(measureTextWidth('orders', 14, 'ui'));
  });
});

describe('measureCardWidth', () => {
  it('內容放得下時維持最小寬度', () => {
    expect(measureCardWidth(card([row('orders', 'SELECT')]))).toBe(CARD_WIDTH);
  });

  it('最長的一列放不下時，卡片撐寬到放得下名稱和註記', () => {
    const longRow = row('form_instance_signature_history_archive', 'SELECT／INSERT／DELETE');
    const width = measureCardWidth(card([row('orders', 'SELECT'), longRow]));

    expect(width).toBeGreaterThan(CARD_WIDTH);
    expect(width).toBeGreaterThan(measureTextWidth(longRow.label, 14, 'ui') + measureTextWidth(longRow.note, 13, 'ui'));
  });

  it('方法的簽章也算進寬度', () => {
    const withSignature = measureCardWidth(card([row('LoadAsync', '', '(int orderId, CancellationToken cancellationToken) => Task<OrderDetailView>')]));

    expect(withSignature).toBeGreaterThan(CARD_WIDTH);
  });

  it('標題、標題下的路徑、底部說明太長時也撐寬', () => {
    expect(measureCardWidth(card([], { title: 'FormInstanceSignatureHistoryArchiveRepository' }))).toBeGreaterThan(CARD_WIDTH);
    expect(measureCardWidth(card([], { location: 'frontend/src/features/insight/report/components/ReportRollDetailPanel.tsx' }))).toBeGreaterThan(CARD_WIDTH);
    expect(measureCardWidth(card([], { footer: ['碰到 3 張表：form_instance_signature_history、form_instance_value_note_history、form_schema'] }))).toBeGreaterThan(CARD_WIDTH);
  });
});

describe('readCardWidth', () => {
  it('排版時記下的寬度優先', () => {
    expect(readCardWidth(card([], { width: 512 }))).toBe(512);
    expect(readCardWidth(card([]))).toBe(CARD_WIDTH);
  });
});
