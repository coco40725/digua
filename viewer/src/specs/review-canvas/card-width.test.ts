import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, type CardModel, type CardRow } from '../../view-data/card-model';
import { measureCardWidth, measureTextWidth } from '../../layout/card-width';

const row = (label: string, note = '', signature?: string): CardRow => ({ id: label, label, note, tone: 'plain', dimmed: false, signature });

const card = (members: CardRow[], overrides: Partial<CardModel> = {}): CardModel => ({
  id: 'card', kind: 'table', title: 'orders', tag: '資料表', detail: '', region: 'database', members, footer: [],
  changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100, ...overrides,
});

describe('功能：MR 審核的畫布', () => {
  describe('規則：卡片夠寬，名字和說明都放得下，不截斷', () => {
    it('最長的一列放不下時，卡片變寬', () => {
      const longRow = row('form_instance_signature_history_archive', 'SELECT／INSERT／DELETE');
      const width = measureCardWidth(card([row('orders', 'SELECT'), longRow]));

      expect(width).toBeGreaterThan(CARD_WIDTH);
      expect(width).toBeGreaterThan(measureTextWidth(longRow.label, 14, 'ui') + measureTextWidth(longRow.note, 13, 'ui'));
    });

    it('方法的參數也算進寬度', () => {
      const withSignature = measureCardWidth(card([row('LoadAsync', '', '(int orderId, CancellationToken cancellationToken) => Task<OrderDetailView>')]));

      expect(withSignature).toBeGreaterThan(CARD_WIDTH);
    });

    it('標題、路徑、底部說明太長，一樣變寬', () => {
      expect(measureCardWidth(card([], { title: 'FormInstanceSignatureHistoryArchiveRepository' }))).toBeGreaterThan(CARD_WIDTH);
      expect(measureCardWidth(card([], { location: 'frontend/src/features/insight/report/components/ReportRollDetailPanel.tsx' }))).toBeGreaterThan(CARD_WIDTH);
      expect(measureCardWidth(card([], { footer: ['碰到 3 張表：form_instance_signature_history、form_instance_value_note_history、form_schema'] }))).toBeGreaterThan(CARD_WIDTH);
    });
  });
});
