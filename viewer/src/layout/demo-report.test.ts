import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { buildArchitectureStructure } from './architecture-canvas';
import type { CardModel } from '../view-data/card-model';
import { collectTracedEdges } from '../filter/edge-trace';
import type { LayoutGroup } from '../view-data/layout-groups';
import { parseViewData } from '../view-data/parse-view-data';
import { readRawViewData } from '../view-data/raw/relations';
import { buildReviewStructure, type ReviewStructure } from './review-canvas';
import { listReviewChanges } from '../view-data/review-changes';
import { buildReviewUnits, type ReviewUnit } from '../view-data/review-units';
import { isWriteOperation } from '../view-data/table-impacts';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const units = buildReviewUnits(report);
const allUnits = [...units.page, ...units.api];

const listPlaced = (children: readonly (LayoutGroup | string)[]): string[] => children.flatMap((child) => (typeof child === 'string' ? [child] : listPlaced(child.children)));

function buildStructure(unit: ReviewUnit, changesOnly: boolean, pins?: ReadonlyMap<string, string>): ReviewStructure {
  return buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(), changesOnly, pins });
}

function pinEveryNeighbor(structure: ReviewStructure): Map<string, string> {
  return new Map([...structure.neighbors].flatMap(([cardId, neighbors]) => [...neighbors.up, ...neighbors.down].map((neighbor) => [neighbor.id, cardId] as const)));
}

function listLayoutProblems(structure: ReviewStructure): string[] {
  const placed = listPlaced(structure.groups);
  const cardIds = new Set(structure.cards.map((card) => card.id));
  const unplaced = structure.cards.filter((card) => !placed.includes(card.id)).map((card) => `沒放進群組：${card.id}`);
  const twice = placed.filter((id, index) => placed.indexOf(id) !== index).map((id) => `放了兩次：${id}`);
  const dangling = structure.edges.filter((edge) => !cardIds.has(edge.source) || !cardIds.has(edge.target)).map((edge) => `線連到不存在的卡：${edge.id}`);

  return [...unplaced, ...twice, ...dangling];
}

describe('整份 demo 報告：系統架構的資料表', () => {
  it('程式碼對每張表的每個操作都列出來，有寫入的表標成寫入，不只列這次 MR 碰到的', () => {
    const structure = buildArchitectureStructure({ report, expandedModules: new Set(), expandedCards: new Set() });
    const tableRows = structure.cards.filter((card) => card.kind === 'database').flatMap((card) => card.members);
    const rowByTable = new Map(tableRows.map((row) => [row.label, row]));
    const accesses = [...(report.column_access ?? []), ...(report.tables ?? []).flatMap((table) => table.operations.map((operation) => ({ table: table.table, operation })))];

    expect(accesses.some((access) => isWriteOperation(access.operation))).toBe(true);

    for (const access of accesses) {
      expect(rowByTable.get(access.table)?.note.split('／'), `${access.table} ${access.operation}`).toContain(access.operation);
    }

    for (const access of accesses.filter((candidate) => isWriteOperation(candidate.operation))) {
      expect(rowByTable.get(access.table)?.tone, access.table).toBe('write');
    }
  });
});

describe('整份 demo 報告：MR 畫布每張卡都排得進版面', () => {
  it('每個頁面與 API、兩種模式、每張卡都叫出鄰居時，卡都放進群組，線兩端的卡都存在', () => {
    expect(allUnits.length).toBeGreaterThan(0);

    for (const unit of allUnits) {
      for (const changesOnly of [true, false]) {
        const structure = buildStructure(unit, changesOnly);
        const pinned = changesOnly ? buildStructure(unit, true, pinEveryNeighbor(structure)) : structure;

        expect(listLayoutProblems(structure), `${unit.title} changesOnly=${changesOnly}`).toEqual([]);
        expect(listLayoutProblems(pinned), `${unit.title} 叫出所有鄰居`).toEqual([]);
      }
    }
  });
});

describe('整份 demo 報告：畫面上的卡和線都來自 ViewData', () => {
  it('MR 畫布的每張卡都是 ViewData 的卡，每條線都是 ViewData 的邊', () => {
    const cardKeys = new Set(report.cards.map((card) => card.key));
    const edgeEnds = new Set(readRawViewData(report).edges.map((edge) => `${edge.from}>${edge.to}`));

    for (const unit of allUnits) {
      const structure = buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });

      expect(structure.cards.filter((card) => !cardKeys.has(card.id)).map((card) => card.id), unit.title).toEqual([]);
      expect(structure.edges.filter((edge) => !edgeEnds.has(edge.id.slice(0, edge.id.indexOf('@')))).map((edge) => edge.id), unit.title).toEqual([]);
    }
  });
});

describe('整份 demo 報告：左邊的上下游名單和畫出來的線一致', () => {
  it('點任一張卡往下、往上追，畫出來的線連到的卡都在名單裡', () => {
    for (const unit of allUnits) {
      const structure = buildStructure(unit, true);

      for (const card of structure.cards as CardModel[]) {
        const neighbors = structure.neighbors.get(card.id) ?? { up: [], down: [] };
        const traced = collectTracedEdges(structure.edges, [{ point: { cardId: card.id }, direction: 'both' }]);
        const edgesById = new Map(structure.edges.map((edge) => [edge.id, edge]));
        const downTargets = [...traced].filter(([, flow]) => flow === 'down').map(([id]) => edgesById.get(id)?.target);
        const upSources = [...traced].filter(([, flow]) => flow === 'up').map(([id]) => edgesById.get(id)?.source);

        for (const target of downTargets) {
          expect(neighbors.down.map((neighbor) => neighbor.id), `${unit.title}：${card.id} 往下畫到 ${target}`).toContain(target);
        }

        for (const source of upSources) {
          expect(neighbors.up.map((neighbor) => neighbor.id), `${unit.title}：${card.id} 往上畫到 ${source}`).toContain(source);
        }
      }
    }
  });
});
