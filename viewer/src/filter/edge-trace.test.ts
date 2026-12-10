import { describe, expect, it } from 'vitest';
import type { CardModel, CardRow, EdgeModel } from '../view-data/card-model';
import { collectTracedEdges, describeTraceStart, findTraceStartParts, locateTraceStart, type TraceDirection } from './edge-trace';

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
  edge('repo', 'out:repo.read', 'api', 'in:api.load'),
];

const traceIds = (focusIds: string[], direction: TraceDirection) => {
  const starts = focusIds.flatMap((focusId) => locateTraceStart(cards, focusId) ?? []).map((point) => ({ point, direction }));

  return [...collectTracedEdges(edges, starts).keys()].sort();
};

describe('點卡片或方法時，只畫它往上或往下的一層', () => {
  it('下游只畫這個方法直接呼叫出去的線，不往下一層延伸', () => {
    expect(traceIds(['api.save'], 'down')).toEqual(['api.save>repo.write']);
  });

  it('點整張卡時卡上每個方法都算起點，但還是只畫一層', () => {
    expect(traceIds(['api'], 'down')).toEqual(['api.load>repo.read', 'api.save>repo.write']);
  });

  it('上游只畫直接呼叫進來的線；線接到整張卡時，卡上每個方法都算被呼叫', () => {
    expect(traceIds(['api.load'], 'up')).toEqual(['page>api', 'repo.read>api.load'].sort());
  });

  it('互相呼叫時，兩個方向各畫一層，不會繞一圈再回來', () => {
    expect(traceIds(['repo.read'], 'down')).toEqual(['repo.read>api.load', 'repo.read>table'].sort());
  });

  it('再點下一張卡，就多展開那一層；全部時分得出上游和下游', () => {
    const starts = ['api.save', 'repo.write'].flatMap((focusId) => locateTraceStart(cards, focusId) ?? []).map((point) => ({ point, direction: 'both' as const }));
    const flows = collectTracedEdges(edges, starts);

    expect([...flows.keys()].sort()).toEqual(['api.save>repo.write', 'page>api', 'repo.write>table'].sort());
    expect(flows.get('repo.write>table')).toBe('down');
    expect(collectTracedEdges(edges, [{ point: { cardId: 'api' }, direction: 'both' }]).get('page>api')).toBe('up');
  });

  it('每個選取各自決定方向：一張看下游、另一張看上游', () => {
    const flows = collectTracedEdges(edges, [{ point: { cardId: 'page' }, direction: 'down' }, { point: { cardId: 'table' }, direction: 'up' }]);

    expect([...flows.keys()].sort()).toEqual(['page>api', 'repo.read>table', 'repo.write>table'].sort());
    expect(flows.get('page>api')).toBe('down');
    expect(flows.get('repo.write>table')).toBe('up');
  });

  it('選取清單上的名字：卡片用標題，方法用「方法 · 卡片」', () => {
    expect(describeTraceStart(cards, 'repo')).toBe('repo');
    expect(describeTraceStart(cards, 'repo.read')).toBe('repo.read · repo');
    expect(describeTraceStart([{ ...card('database', ['table:orders']), kind: 'database' }], 'table:orders')).toBe('table:orders');
  });

  it('選取清單分兩行：上面是方法或卡片，下面是它在哪張卡', () => {
    expect(findTraceStartParts(cards, 'repo')).toEqual({ name: 'repo' });
    expect(findTraceStartParts(cards, 'repo.read')).toEqual({ name: 'repo.read', owner: 'repo' });
    expect(findTraceStartParts([{ ...card('database', ['table:orders']), kind: 'database' }], 'table:orders')).toEqual({ name: 'table:orders', owner: 'database' });
  });

  it('隱藏的選取不畫線，但其他選取照畫', () => {
    const flows = collectTracedEdges(edges, [{ point: { cardId: 'page' }, direction: 'hidden' }, { point: { cardId: 'table' }, direction: 'up' }]);

    expect([...flows.keys()].sort()).toEqual(['repo.read>table', 'repo.write>table'].sort());
  });

  it('找不到的卡片不追', () => {
    expect(locateTraceStart(cards, 'missing')).toBeUndefined();
  });
});

describe('從改動往下追，只走改到的行碰到的線', () => {
  it('改動沒碰到的下游線，往下追時不畫；從那個下游往上追仍然畫', () => {
    const lines = [edge('page', 'out', 'api', 'in'), { ...edge('page', 'out', 'repo', 'in'), offChange: true }];
    const traceFrom = (cardId: string, direction: TraceDirection) => [...collectTracedEdges(lines, [{ point: { cardId }, direction }]).keys()];

    expect(traceFrom('page', 'down')).toEqual(['page>api']);
    expect(traceFrom('repo', 'up')).toEqual(['page>repo']);
  });
});

describe('上下游只看這張卡自己的線，收在它底下的檔案的線不算', () => {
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
