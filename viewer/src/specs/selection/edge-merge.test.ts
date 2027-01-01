import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../../view-data/card-model';
import { mergeCardEdges } from '../../layout/edge-merge';

const card = (id: string, left: number): CardModel => ({
  id, kind: 'class', title: id, tag: '', detail: '', region: 'backend', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: left, y: 0, height: 100,
});

const edge = (id: string, source: string, target: string, kind = 'calls'): EdgeModel => ({
  id, source, target, sourceHandle: `out:${id}.from`, targetHandle: `in:${id}.to`, kind, focused: true, dimmed: false, indirect: false,
});

const cardsById = new Map([card('api', 0), card('repo', 400), card('table', 800)].map((candidate) => [candidate.id, candidate]));

describe('功能：選取和上下游', () => {
  describe('規則：呼叫同一張卡好幾次只畫一條線，讀和寫分開畫', () => {
    it('同一張卡呼叫另一張的兩個方法，合成一條', () => {
      const merged = mergeCardEdges([edge('save', 'api', 'repo'), edge('load', 'api', 'repo'), edge('write', 'repo', 'table', 'writes')], cardsById);

      expect(merged.map((candidate) => [candidate.source, candidate.target, candidate.kind])).toEqual([['api', 'repo', 'calls'], ['repo', 'table', 'writes']]);
      expect(merged.every((candidate) => candidate.targetHandle === 'in' && candidate.sourceHandle === 'out')).toBe(true);
      expect(merged[0]?.route?.length).toBeGreaterThan(1);
    });

    it('同一張表有讀也有寫，畫兩條', () => {
      const merged = mergeCardEdges([edge('write', 'repo', 'table', 'writes'), edge('read', 'repo', 'table', 'reads')], cardsById);

      expect(merged).toHaveLength(2);
    });
  });
});
