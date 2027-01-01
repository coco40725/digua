import { describe, expect, it } from 'vitest';
import type { DependencyUnit, ExternalGroup } from '../../view-data/architecture';
import { describeExternalSubline, describeUnitCard, measureExternalExtraHeight, measureUnitsExtraHeight } from '../../layout/unit-card-text';

const unit = (name: string, overrides: Partial<DependencyUnit> = {}): DependencyUnit => ({ id: `backend:${name}`, name, kind: 'folder', region: 'backend', class_count: 4, ...overrides }) as DependencyUnit;

describe('功能：相依地圖', () => {
  describe('規則：外部服務卡列出每一個名字，資料表太多時寫還有幾張', () => {
    it('外部服務全部列名；資料表列兩張，寫明還有幾張、點開看全部', () => {
      const services = { id: 'external:http', kind: 'http', name: 'http', members: ['GlitchTipHeartbeatSender', 'SlackPostbackAlertSender', 'WebFormsConversation'] } as ExternalGroup;
      const tables = { id: 'external:database', kind: 'database', name: 'database', members: ['a', 'b', 'c', 'd'] } as ExternalGroup;

      expect(describeExternalSubline(services)).toContain('WebFormsConversation');
      expect(measureExternalExtraHeight(services)).toBeGreaterThan(0);
      expect(describeExternalSubline(tables)).toMatch(/2/);
      expect(describeExternalSubline(tables)).not.toContain('…');
    });
  });

  describe('規則：卡片名字放不下就折行，不截斷', () => {
    it('名字太長時整層的卡一起加高', () => {
      const long = unit('FormInstanceAggregateRevisionHistorySnapshots', { kinds: { class: 12, record: 8, interface: 3, enum: 2, delegate: 1 } });

      expect(describeUnitCard({ unit: long }, true).title).toBe('FormInstanceAggregateRevisionHistorySnapshots/');
      expect(measureUnitsExtraHeight([{ unit: unit('Auth') }, { unit: long }], true)).toBeGreaterThan(20);
    });
  });
});
