import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { routeRelationLanes } from './relation-lanes';

const card = (id: string, left: number, top: number, columns: string[]): CardModel => ({
  id, kind: 'table', title: id, tag: '', detail: '', region: 'database', members: columns.map((column) => ({ id: `col:${id}.${column}`, label: column, note: '', tone: 'plain', dimmed: false })),
  footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: left, y: top, width: 300, height: 200,
});

const edge = (source: string, sourceRow: string, target: string, targetRow: string): EdgeModel => ({
  id: `${source}.${sourceRow}>${target}.${targetRow}`, source, target, sourceHandle: `out:col:${source}.${sourceRow}`, targetHandle: `in:col:${target}.${targetRow}`,
  kind: 'relation', focused: false, dimmed: false, indirect: false, ends: { source: 'one', target: 'zero-or-many' },
});

const cards = [card('near', 0, 0, ['id']), card('far', 0, 800, ['id']), card('focus', 600, 0, ['a', 'b', 'c'])];
const lanes = routeRelationLanes(cards, [edge('near', 'id', 'focus', 'b'), edge('far', 'id', 'focus', 'a'), edge('near', 'id', 'focus', 'c')]);
const laneOf = (index: number) => lanes[index]?.ends?.laneX ?? Number.NaN;

describe('不是規則：計算細節', () => {
  it('一條線的起點和另一條線的終點在同一個高度時，先轉彎的是起點那條，兩段橫線才不會疊在一起', () => {
    expect(laneOf(0)).toBeLessThan(laneOf(1));
  });

  it('同一欄出去的線共用一條通道', () => {
    expect(laneOf(0)).toBe(laneOf(2));
  });

  it('通道都在兩欄卡片中間', () => {
    expect(lanes.every((line) => (line.ends?.laneX ?? 0) > 300 && (line.ends?.laneX ?? 0) < 600)).toBe(true);
  });
});
