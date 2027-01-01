import { describe, expect, it } from 'vitest';
import type { CardModel, CardRow, EdgeModel } from '../../view-data/card-model';
import { collectTracedEdges, describeTraceStart, findTraceStartParts, locateTraceStart, type TraceDirection } from '../../filter/edge-trace';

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

describe('功能：選取和上下游', () => {
  describe('規則：點一張卡或一個方法，只亮直接相連的線', () => {
    it('選方法，只亮它直接呼叫的，再下一層不亮', () => {
      expect(traceIds(['api.save'], 'down')).toEqual(['api.save>repo.write']);
    });

    it('選整張卡，卡上每個方法都算，還是只亮一層', () => {
      expect(traceIds(['api'], 'down')).toEqual(['api.load>repo.read', 'api.save>repo.write']);
    });

    it('上游也只亮直接呼叫它的', () => {
      expect(traceIds(['api.load'], 'up')).toEqual(['page>api', 'repo.read>api.load'].sort());
    });

    it('互相呼叫時兩邊各亮一層，不會繞回來', () => {
      expect(traceIds(['repo.read'], 'down')).toEqual(['repo.read>api.load', 'repo.read>table'].sort());
    });

    it('再選下一張，就多亮那一層，上游和下游分得出來', () => {
      const starts = ['api.save', 'repo.write'].flatMap((focusId) => locateTraceStart(cards, focusId) ?? []).map((point) => ({ point, direction: 'both' as const }));
      const flows = collectTracedEdges(edges, starts);

      expect([...flows.keys()].sort()).toEqual(['api.save>repo.write', 'page>api', 'repo.write>table'].sort());
      expect(flows.get('repo.write>table')).toBe('down');
      expect(collectTracedEdges(edges, [{ point: { cardId: 'api' }, direction: 'both' }]).get('page>api')).toBe('up');
    });
  });

  describe('規則：每個選取可以各自看上游、看下游、看全部或隱藏', () => {
    it('一張看下游，另一張看上游', () => {
      const flows = collectTracedEdges(edges, [{ point: { cardId: 'page' }, direction: 'down' }, { point: { cardId: 'table' }, direction: 'up' }]);

      expect([...flows.keys()].sort()).toEqual(['page>api', 'repo.read>table', 'repo.write>table'].sort());
      expect(flows.get('page>api')).toBe('down');
      expect(flows.get('repo.write>table')).toBe('up');
    });

    it('隱藏一個，其他選取的線還在', () => {
      const flows = collectTracedEdges(edges, [{ point: { cardId: 'page' }, direction: 'hidden' }, { point: { cardId: 'table' }, direction: 'up' }]);

      expect([...flows.keys()].sort()).toEqual(['repo.read>table', 'repo.write>table'].sort());
    });
  });

  describe('規則：選取照先後編號，畫布上的卡掛同一個號碼', () => {
    it('方法寫成「方法 · 卡片」', () => {
      expect(describeTraceStart(cards, 'repo')).toBe('repo');
      expect(describeTraceStart(cards, 'repo.read')).toBe('repo.read · repo');
      expect(describeTraceStart([{ ...card('database', ['table:orders']), kind: 'database' }], 'table:orders')).toBe('table:orders');
    });

    it('清單上一行寫方法，下一行寫在哪張卡', () => {
      expect(findTraceStartParts(cards, 'repo')).toEqual({ name: 'repo' });
      expect(findTraceStartParts(cards, 'repo.read')).toEqual({ name: 'repo.read', owner: 'repo' });
      expect(findTraceStartParts([{ ...card('database', ['table:orders']), kind: 'database' }], 'table:orders')).toEqual({ name: 'table:orders', owner: 'database' });
    });
  });
});
