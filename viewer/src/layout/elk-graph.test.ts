import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { buildElkGraph, formatPortId, measureGroupHeadingWidth } from './elk-graph';

function buildCard(id: string, kind: CardModel['kind'], rowIds: readonly string[]): CardModel {
  const members = rowIds.map((rowId) => ({ id: rowId, label: rowId })) as unknown as CardModel['members'];

  return { id, kind, members, height: 100 } as unknown as CardModel;
}

function buildEdge(target: string, targetHandle: string): EdgeModel {
  return { id: `service>${target}|${targetHandle}`, source: 'service', target, sourceHandle: 'out', targetHandle } as unknown as EdgeModel;
}

describe('buildElkGraph', () => {
  const cards = [buildCard('service', 'class', []), buildCard('database', 'database', ['table:dbo.Orders'])];

  it('資料表在資料庫卡片上時，線接到那一列', () => {
    const graph = buildElkGraph([], cards, [buildEdge('database', 'in:table:dbo.Orders')]);

    expect(graph.edges?.[0]?.targets).toEqual([formatPortId('database', 'table:dbo.Orders')]);
  });

  it('資料表不在結構裡時，線改接資料庫卡片本身', () => {
    const graph = buildElkGraph([], cards, [buildEdge('database', 'in:table:dbo.V01')]);

    expect(graph.edges?.[0]?.targets).toEqual(['database']);
  });

  it('端點卡片不存在的線不送進排版', () => {
    const graph = buildElkGraph([], cards, [buildEdge('missing', 'in')]);

    expect(graph.edges).toEqual([]);
  });
});

describe('measureGroupHeadingWidth', () => {
  it('框至少要寬到標題整行放得下，名字越長框越寬，不把標題截掉', () => {
    const short = measureGroupHeadingWidth({ label: 'i18n', level: 1 });
    const long = measureGroupHeadingWidth({ label: 'eform/productionRecord › formService/features/resumePosition', level: 1 });

    expect(long).toBeGreaterThan(short);
    expect(long).toBeGreaterThan(420);
  });

  it('框名寫進 ELK 的最小寬度', () => {
    const graph = buildElkGraph([{ id: 'group:frontend', region: 'frontend', label: '前端', level: 0, children: [{ id: 'frame', region: 'frontend', label: 'eform/productionRecord › pages/recordPage', level: 1, children: ['service'] }] }], [{ ...buildCard('service', 'class', []), width: 232 }], []);
    const frame = graph.children?.[0]?.children?.[0];

    expect(frame?.layoutOptions?.['elk.nodeSize.minimum']).toBe(`(${measureGroupHeadingWidth({ label: 'eform/productionRecord › pages/recordPage', level: 1 })}, 110)`);
  });
});
