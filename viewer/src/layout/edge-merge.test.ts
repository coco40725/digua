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

describe('不是規則：計算細節', () => {
  it('合成的線沿用排版排好的卡片路線，沒有排版路線時才用直接折線', () => {
    const laid = { ...edge('save', 'api', 'repo'), cardRoute: [{ x: 320, y: 50 }, { x: 360, y: 50 }, { x: 360, y: 80 }, { x: 400, y: 80 }] };

    expect(mergeCardEdges([laid], cardsById)[0]?.route).toEqual(laid.cardRoute);
  });
});
