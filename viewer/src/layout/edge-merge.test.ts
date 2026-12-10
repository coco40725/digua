import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { mergeCardEdges } from './edge-merge';

const card = (id: string, left: number): CardModel => ({
  id, kind: 'class', title: id, tag: '', detail: '', region: 'backend', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: left, y: 0, height: 100,
});

const edge = (id: string, source: string, target: string, kind = 'calls'): EdgeModel => ({
  id, source, target, sourceHandle: `out:${id}.from`, targetHandle: `in:${id}.to`, kind, focused: true, dimmed: false, indirect: false,
});

const cardsById = new Map([card('api', 0), card('repo', 400), card('table', 800)].map((candidate) => [candidate.id, candidate]));

describe('箭頭指到類別時，同一對卡片之間只畫一條線', () => {
  it('同一對卡片、同一種線的多個方法合成一條，箭頭改指整張卡', () => {
    const merged = mergeCardEdges([edge('save', 'api', 'repo'), edge('load', 'api', 'repo'), edge('write', 'repo', 'table', 'writes')], cardsById);

    expect(merged.map((candidate) => [candidate.source, candidate.target, candidate.kind])).toEqual([['api', 'repo', 'calls'], ['repo', 'table', 'writes']]);
    expect(merged.every((candidate) => candidate.targetHandle === 'in' && candidate.sourceHandle === 'out')).toBe(true);
    expect(merged[0]?.route?.length).toBeGreaterThan(1);
  });

  it('合成的線沿用排版排好的卡片路線，沒有排版路線時才用直接折線', () => {
    const laid = { ...edge('save', 'api', 'repo'), cardRoute: [{ x: 320, y: 50 }, { x: 360, y: 50 }, { x: 360, y: 80 }, { x: 400, y: 80 }] };

    expect(mergeCardEdges([laid], cardsById)[0]?.route).toEqual(laid.cardRoute);
  });

  it('讀和寫到同一張表分開畫，不合成一條', () => {
    const merged = mergeCardEdges([edge('write', 'repo', 'table', 'writes'), edge('read', 'repo', 'table', 'reads')], cardsById);

    expect(merged).toHaveLength(2);
  });
});
