import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../../view-data/card-model';
import { markTableEdges } from '../../layout/table-edges';

const card = (id: string, region: CardModel['region'], title = id): CardModel => ({
  id, kind: region === 'database' ? 'table' : 'class', title, tag: '', detail: '', region, members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 120,
});

const edge = (source: string, target: string, overrides: Partial<EdgeModel> = {}): EdgeModel => ({
  id: `${source}>${target}`, source, target, sourceHandle: 'out', targetHandle: 'in', kind: 'reads', focused: false, dimmed: false, indirect: false, ...overrides,
});

const cards = [card('page', 'frontend'), card('repo', 'backend'), card('service', 'backend'), card('t1', 'database', 'orders'), card('t2', 'database', 'customers'), card('t3', 'database', 'audit'), card('t4', 'database', 'items')];
const edges = [edge('page', 'service', { kind: 'requests' }), edge('service', 'repo', { kind: 'calls' }), edge('repo', 't1'), edge('repo', 't2', { kind: 'writes' }), edge('repo', 't3'), edge('repo', 't4'), edge('t1', 't2', { kind: 'foreign-key' })];

describe('功能：MR 審核的畫布', () => {
  describe('規則：後端連到資料表的線點了才畫，平常由卡片寫出碰到哪些表', () => {
    it('後端到資料表的線先不畫，其他線照舊', () => {
      const marked = markTableEdges(cards, edges);

      expect(marked.edges.filter((candidate) => candidate.onDemand).map((candidate) => candidate.id)).toEqual(['repo>t1', 'repo>t2', 'repo>t3', 'repo>t4']);
    });

    it('卡片底部列出碰到的每一張表，一行三張，多的往下寫', () => {
      const repo = markTableEdges(cards, edges).cards.find((candidate) => candidate.id === 'repo');

      expect(repo?.footer).toEqual(['碰到 4 張表：audit、customers、items、', 'orders']);
      expect(repo?.height).toBeGreaterThan(120);
      expect(markTableEdges(cards, edges).cards.find((candidate) => candidate.id === 'service')?.footer).toEqual([]);
    });

    it('連到搜尋索引的線照常畫，不寫成「碰到 N 張表」', () => {
      const index = { ...card('external:Elasticsearch', 'database'), kind: 'external' } as CardModel;
      const marking = markTableEdges([card('repo', 'backend'), card('t1', 'database'), index], [edge('repo', 't1'), edge('repo', 'external:Elasticsearch', { kind: 'calls' })]);

      expect(marking.edges.find((line) => line.target === 'external:Elasticsearch')?.onDemand).toBeUndefined();
      expect(marking.cards.find((box) => box.id === 'repo')?.footer).toEqual(['碰到 1 張表：t1']);
    });
  });
});
