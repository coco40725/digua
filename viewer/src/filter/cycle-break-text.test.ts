import { describe, expect, it } from 'vitest';
import type { BreakEdge, CycleBreak } from '../view-data/architecture';
import { describeCycleBreak, listCutSiteLines } from './cycle-break-text';

const unitName = (unitId: string) => unitId.split(':').at(-1) ?? unitId;
const memberName = (symbolId: string) => symbolId.split(':').at(-1) ?? symbolId;

const SINGLE_CUT: BreakEdge = {
  from: 'frontend:model',
  to: 'frontend:eform',
  count: 1,
  sites: [{ path: 'frontend/src/eform/productionRecord/model/tasks.ts', line: 66, kind: 'implements', from: 'ts:staffRoster.ts:staffSuggestions', to: 'ts:fieldRules.ts:listSuggestions' }],
};

const WIDE_CUT: BreakEdge = {
  from: 'frontend:eform',
  to: 'frontend:api',
  count: 70,
  sites: [
    { path: 'frontend/src/eform/reads.ts', line: 13, kind: 'calls', from: 'ts:reads.ts:readOne', to: 'ts:client.ts:fetchOne' },
    { path: 'frontend/src/eform/reads.ts', line: 34, kind: 'calls', from: 'ts:reads.ts:readTwo', to: 'ts:client.ts:fetchTwo' },
  ],
};

describe('解開循環的說明', () => {
  it('只有一處引用的線寫出檔名和行號，好幾處的寫數量，引用少的照 core 的順序排前面', () => {
    const cycleBreak: CycleBreak = { references: 71, exact: true, edges: [SINGLE_CUT, WIDE_CUT] };

    expect(describeCycleBreak(cycleBreak, unitName)).toBe('拿掉 71 處引用可以解開：model → eform（tasks.ts:66）、eform → api（70 處）');
  });

  it('貪婪排法找到的一組會說不一定最少', () => {
    const cycleBreak: CycleBreak = { references: 1, exact: false, edges: [SINGLE_CUT] };

    expect(describeCycleBreak(cycleBreak, unitName)).toBe('拿掉這 1 處引用可以解開，但不一定最少：model → eform（tasks.ts:66）');
  });

  it('格子的說明列出每一處引用的完整路徑、關係和兩端，沒列到的寫還有幾處', () => {
    expect(listCutSiteLines(WIDE_CUT, memberName)).toEqual([
      '這條線是解開循環最省做法的一部分，引用在：',
      'frontend/src/eform/reads.ts:13 · 呼叫 · readOne → fetchOne',
      'frontend/src/eform/reads.ts:34 · 呼叫 · readTwo → fetchTwo',
      '還有 68 處沒列出',
    ]);
    expect(listCutSiteLines(SINGLE_CUT, memberName).at(-1)).toBe('frontend/src/eform/productionRecord/model/tasks.ts:66 · 實作 · staffSuggestions → listSuggestions');
  });
});
