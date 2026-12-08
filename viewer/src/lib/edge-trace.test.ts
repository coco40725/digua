import { describe, expect, it } from 'vitest';
import type { CardModel, CardRow, EdgeModel } from './card-model';
import { collectTracedEdges, locateTraceStart } from './edge-trace';

const row = (id: string): CardRow => ({ id, label: id, note: '', tone: 'plain', dimmed: false });

const card = (id: string, memberIds: string[] = []): CardModel => ({
  id, kind: 'class', title: id, tag: '', detail: '', region: 'backend', members: memberIds.map(row), footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 100,
});

const readEndName = (cardId: string, handle: string) => handle.split(':')[1] ?? cardId;

const edge = (source: string, sourceHandle: string, target: string, targetHandle: string): EdgeModel => ({
  id: `${readEndName(source, sourceHandle)}>${readEndName(target, targetHandle)}`, source, target, sourceHandle, targetHandle, kind: 'calls', focused: false, dimmed: false, indirect: false,
});

const cards = [card('page'), card('api', ['api.save', 'api.load']), card('repo', ['repo.write', 'repo.read']), card('table')];
const edges = [
  edge('page', 'out', 'api', 'in'),
  edge('api', 'out:api.save', 'repo', 'in:repo.write'),
  edge('api', 'out:api.load', 'repo', 'in:repo.read'),
  edge('repo', 'out:repo.write', 'table', 'in'),
  edge('repo', 'out:repo.read', 'table', 'in'),
];

const traceIds = (focusId: string, direction: 'down' | 'up' | 'both') => {
  const start = locateTraceStart(cards, focusId);

  return start === undefined ? [] : [...collectTracedEdges(edges, [start], direction).keys()].sort();
};

describe('點卡片或方法時，照方向追出要畫的線', () => {
  it('往下只追這個方法呼叫出去的那條鏈，不會因為同一張卡上的其他方法岔出去', () => {
    expect(traceIds('api.save', 'down')).toEqual(['api.save>repo.write', 'repo.write>table'].sort());
  });

  it('往上追誰會走到這個方法；線接到整張卡時，卡上每一列都算走得到', () => {
    expect(traceIds('repo.read', 'up')).toEqual(['api.load>repo.read', 'page>api'].sort());
  });

  it('全部是往上加往下；點整張卡時卡上每一列都是起點', () => {
    expect(traceIds('repo', 'both')).toEqual(edges.map((candidate) => candidate.id).sort());
    expect(traceIds('table', 'down')).toEqual([]);
  });

  it('複選時把每個起點追到的線合起來', () => {
    const starts = ['api.save', 'api.load'].flatMap((id) => locateTraceStart(cards, id) ?? []);

    expect([...collectTracedEdges(edges, starts, 'down').keys()].sort()).toEqual(['api.load>repo.read', 'api.save>repo.write', 'repo.read>table', 'repo.write>table'].sort());
  });

  it('追到收起來的資料夾卡就停，不從它再往外擴散；起點是資料夾卡時照樣從它出發', () => {
    const folderEdges = [edge('api', 'out', 'module:Forms', 'in'), edge('module:Forms', 'out', 'repo', 'in'), edge('repo', 'out', 'table', 'in')];
    const traced = (focusId: string) => [...collectTracedEdges(folderEdges, [{ cardId: focusId }], 'down').keys()].sort();

    expect(traced('api')).toEqual(['api>module:Forms']);
    expect(traced('module:Forms')).toEqual(['module:Forms>repo', 'repo>table'].sort());
  });

  it('全部時，走到起點的線標成上游、從起點出去的線標成下游', () => {
    const start = locateTraceStart(cards, 'api');
    const flows = start === undefined ? new Map() : collectTracedEdges(edges, [start], 'both');

    expect(flows.get('page>api')).toBe('up');
    expect(flows.get('api.save>repo.write')).toBe('down');
  });

  it('找不到的卡片不追', () => {
    expect(locateTraceStart(cards, 'missing')).toBeUndefined();
  });
});
