import { describe, expect, it } from 'vitest';
import type { EdgeModel } from '../../view-data/card-model';
import { collectTracedEdges, type TraceDirection } from '../../filter/edge-trace';

const readEndName = (cardId: string, handle: string) => handle.split(':')[1] ?? cardId;

const edge = (source: string, sourceHandle: string, target: string, targetHandle: string): EdgeModel => ({
  id: `${readEndName(source, sourceHandle)}>${readEndName(target, targetHandle)}`, source, target, sourceHandle, targetHandle, kind: 'calls', focused: false, dimmed: false, indirect: false,
});

describe('功能：追出改動影響到哪裡', () => {
  describe('規則：改動沒碰到的下游，不算進這次改動的影響', () => {
    it('從改動的方法往下追，不畫到沒碰到的那張卡；從那張卡往上追，還是看得到改動的方法', () => {
      const lines = [edge('page', 'out', 'api', 'in'), { ...edge('page', 'out', 'repo', 'in'), offChange: true }];
      const traceFrom = (cardId: string, direction: TraceDirection) => [...collectTracedEdges(lines, [{ point: { cardId }, direction }]).keys()];

      expect(traceFrom('page', 'down')).toEqual(['page>api']);
      expect(traceFrom('repo', 'up')).toEqual(['page>repo']);
    });
  });
});
