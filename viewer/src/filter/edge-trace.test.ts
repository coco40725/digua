import { describe, expect, it } from 'vitest';
import type { CardModel, CardRow, EdgeModel } from '../view-data/card-model';
import { collectTracedEdges, locateTraceStart, type TraceDirection } from './edge-trace';

const row = (id: string): CardRow => ({ id, label: id, note: '', tone: 'plain', dimmed: false });

const card = (id: string, memberIds: string[] = []): CardModel => ({
  id, kind: 'class', title: id, tag: '', detail: '', region: 'backend', members: memberIds.map(row), footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100,
});

const readEndName = (cardId: string, handle: string) => handle.split(':')[1] ?? cardId;

const edge = (source: string, sourceHandle: string, target: string, targetHandle: string): EdgeModel => ({
  id: `${readEndName(source, sourceHandle)}>${readEndName(target, targetHandle)}`, source, target, sourceHandle, targetHandle, kind: 'calls', focused: false, dimmed: false, indirect: false,
});

const cards = [card('page'), card('api', ['api.save', 'api.load']), card('repo', ['repo.write', 'repo.read']), card('table')];

describe('不是規則：計算細節', () => {
  it('找不到的卡片不追', () => {
    expect(locateTraceStart(cards, 'missing')).toBeUndefined();
  });

  it('兩端只要有一端是收起來的檔案，線就不畫：起點收在這張卡底下、或終點收在別張卡底下都一樣', () => {
    const lines = [
      edge('page', 'out', 'api', 'in'), { ...edge('page', 'out', 'repo', 'in'), foldedSource: true }, { ...edge('page', 'out', 'table', 'in'), foldedTarget: true },
      { ...edge('table', 'out', 'page', 'in'), foldedTarget: true }, { ...edge('api', 'out', 'page', 'in'), foldedSource: true }, edge('repo', 'out', 'page', 'in'),
    ];
    const traceFrom = (cardId: string, direction: TraceDirection) => [...collectTracedEdges(lines, [{ point: { cardId }, direction }]).keys()].sort();

    expect(traceFrom('page', 'down')).toEqual(['page>api']);
    expect(traceFrom('page', 'up')).toEqual(['repo>page']);
  });
});
