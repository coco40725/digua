import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import type { LayoutGroup } from '../../view-data/layout-groups';
import { parseViewData } from '../../view-data/parse-view-data';
import { readRawViewData } from '../../view-data/raw/relations';
import { buildReviewStructure, type ReviewStructure } from '../../layout/review-canvas';
import { listReviewChanges } from '../../view-data/review-changes';
import { buildReviewUnits, type ReviewUnit } from '../../view-data/review-units';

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

describe('功能：MR 審核的畫布', () => {
  describe('規則：收起卡片不會留下斷掉的線', () => {
    it('示範報告的每個頁面和 API，把鄰居全部叫出來，每張卡都在框裡，每條線兩端都有卡', () => {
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

  describe('規則：畫面上的卡和線都是報告裡有的，不會自己生出來', () => {
    it('示範報告每個頁面和 API 全部展開，每張卡、每條線都查得到', () => {
      const cardKeys = new Set(report.cards.map((card) => card.key));
      const edgeEnds = new Set(readRawViewData(report).edges.map((edge) => `${edge.from}>${edge.to}`));

      for (const unit of allUnits) {
        const structure = buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });

        expect(structure.cards.filter((card) => !cardKeys.has(card.id)).map((card) => card.id), unit.title).toEqual([]);
        expect(structure.edges.filter((edge) => !edgeEnds.has(edge.id.slice(0, edge.id.indexOf('@')))).map((edge) => edge.id), unit.title).toEqual([]);
      }
    });
  });
});
