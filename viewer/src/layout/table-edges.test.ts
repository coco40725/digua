import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { buildElkGraph } from './elk-graph';
import { markTableEdges, TABLE_LAYOUT_EDGE_ID } from './table-edges';

const card = (id: string, region: CardModel['region'], title = id): CardModel => ({
  id, kind: region === 'database' ? 'table' : 'class', title, tag: '', detail: '', region, members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 120,
});

const edge = (source: string, target: string, overrides: Partial<EdgeModel> = {}): EdgeModel => ({
  id: `${source}>${target}`, source, target, sourceHandle: 'out', targetHandle: 'in', kind: 'reads', focused: false, dimmed: false, indirect: false, ...overrides,
});

const cards = [card('page', 'frontend'), card('repo', 'backend'), card('service', 'backend'), card('t1', 'database', 'orders'), card('t2', 'database', 'customers'), card('t3', 'database', 'audit'), card('t4', 'database', 'items')];
const edges = [edge('page', 'service', { kind: 'requests' }), edge('service', 'repo', { kind: 'calls' }), edge('repo', 't1'), edge('repo', 't2', { kind: 'writes' }), edge('repo', 't3'), edge('repo', 't4'), edge('t1', 't2', { kind: 'foreign-key' })];

describe('資料表的線不進排版，卡片上改列碰到的表', () => {
  it('只有後端連到資料表的線改成要看才畫，其他線照舊', () => {
    const marked = markTableEdges(cards, edges);

    expect(marked.edges.filter((candidate) => candidate.onDemand).map((candidate) => candidate.id)).toEqual(['repo>t1', 'repo>t2', 'repo>t3', 'repo>t4']);
  });

  it('碰到資料表的卡片列出每一張表，一行三張，多的往下一行寫，卡片高度跟著加', () => {
    const repo = markTableEdges(cards, edges).cards.find((candidate) => candidate.id === 'repo');

    expect(repo?.footer).toEqual(['碰到 4 張表：audit、customers、items、', 'orders']);
    expect(repo?.height).toBeGreaterThan(120);
    expect(markTableEdges(cards, edges).cards.find((candidate) => candidate.id === 'service')?.footer).toEqual([]);
  });

  it('排版不排資料表的線，改用一條後端區到資料庫區的線讓資料庫排在後端後面', () => {
    const marked = markTableEdges(cards, edges);
    const groups = (['frontend', 'backend', 'database'] as const).map((region) => ({ id: `group:${region}`, region, label: region, level: 0, children: marked.cards.filter((candidate) => candidate.region === region).map((candidate) => candidate.id) }));
    const graphEdgeIds = (buildElkGraph(groups, marked.cards, marked.edges).edges ?? []).map((graphEdge) => graphEdge.id);

    expect(graphEdgeIds).toEqual(['page>service', 'service>repo', 't1>t2', TABLE_LAYOUT_EDGE_ID]);
  });
});

describe('搜尋索引在資料庫區，但不算資料表', () => {
  it('連到索引的線照常畫，卡片也不寫成「碰到 N 張表」', () => {
    const index = { ...card('external:Elasticsearch', 'database'), kind: 'external' } as CardModel;
    const marking = markTableEdges([card('repo', 'backend'), card('t1', 'database'), index], [edge('repo', 't1'), edge('repo', 'external:Elasticsearch', { kind: 'calls' })]);

    expect(marking.edges.find((line) => line.target === 'external:Elasticsearch')?.onDemand).toBeUndefined();
    expect(marking.cards.find((box) => box.id === 'repo')?.footer).toEqual(['碰到 1 張表：t1']);
  });
});
