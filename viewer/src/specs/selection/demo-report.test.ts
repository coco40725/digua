import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import type { CardModel } from '../../view-data/card-model';
import { collectTracedEdges } from '../../filter/edge-trace';
import { parseViewData } from '../../view-data/parse-view-data';
import { buildReviewStructure, type ReviewStructure } from '../../layout/review-canvas';
import { listReviewChanges } from '../../view-data/review-changes';
import { buildReviewUnits, type ReviewUnit } from '../../view-data/review-units';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const units = buildReviewUnits(report);
const allUnits = [...units.page, ...units.api];

function buildStructure(unit: ReviewUnit, changesOnly: boolean, pins?: ReadonlyMap<string, string>): ReviewStructure {
  return buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(), changesOnly, pins });
}

describe('功能：選取和上下游', () => {
  describe('規則：左邊列出選取的上下游，跟圖上的線一致', () => {
    it('示範報告每張卡都點過，線連到的卡全在名單裡', () => {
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
});
