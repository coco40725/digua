import { describe, expect, it } from 'vitest';
import type { DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { countWrappedLines } from './card-width';
import { describeExternalSubline, describeUnitCard, measureExternalExtraHeight, measureUnitsExtraHeight } from './unit-card-text';

const unit = (name: string, overrides: Partial<DependencyUnit> = {}): DependencyUnit => ({ id: `backend:${name}`, name, kind: 'folder', region: 'backend', class_count: 4, ...overrides }) as DependencyUnit;

describe('countWrappedLines', () => {
  it('在駝峰、斜線、空白折行，一段放不下時再往下算', () => {
    expect(countWrappedLines('Orders', 200, 16, 'ui')).toBe(1);
    expect(countWrappedLines('FormInstanceAggregateRevisionHistory', 120, 16, 'ui')).toBeGreaterThan(1);
    expect(countWrappedLines('10 component · 8 hook · 1 function', 80, 11, 'code')).toBeGreaterThan(1);
  });
});

describe('相依地圖卡片的字：放不下就折行，卡片跟著長高，不截斷', () => {
  it('名字短的一層不加高', () => {
    expect(measureUnitsExtraHeight([{ unit: unit('Auth') }], true)).toBe(0);
  });

  it('名字或種類那一行放不下時，整層的卡多留折行的高度', () => {
    const long = unit('FormInstanceAggregateRevisionHistorySnapshots', { kinds: { class: 12, record: 8, interface: 3, enum: 2, delegate: 1 } });

    expect(describeUnitCard({ unit: long }, true).title).toBe('FormInstanceAggregateRevisionHistorySnapshots/');
    expect(measureUnitsExtraHeight([{ unit: unit('Auth') }, { unit: long }], true)).toBeGreaterThan(20);
  });

  it('外部服務列出每一個名字；資料表只列兩張，寫明還有幾張、點開看全部', () => {
    const services = { id: 'external:http', kind: 'http', name: 'http', members: ['GlitchTipHeartbeatSender', 'SlackPostbackAlertSender', 'WebFormsConversation'] } as ExternalGroup;
    const tables = { id: 'external:database', kind: 'database', name: 'database', members: ['a', 'b', 'c', 'd'] } as ExternalGroup;

    expect(describeExternalSubline(services)).toContain('WebFormsConversation');
    expect(measureExternalExtraHeight(services)).toBeGreaterThan(0);
    expect(describeExternalSubline(tables)).toMatch(/2/);
    expect(describeExternalSubline(tables)).not.toContain('…');
  });
});
