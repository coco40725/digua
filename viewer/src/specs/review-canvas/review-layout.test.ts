import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { buildElkGraph, type ElkNodeJson } from '../../layout/elk-graph';
import { readElkLayout } from '../../layout/elk-result';
import { parseViewData } from '../../view-data/parse-view-data';
import { buildReviewStructure, normalizeRegionSpans } from '../../layout/review-canvas';
import { listReviewChanges } from '../../view-data/review-changes';
import { buildReviewUnits } from '../../view-data/review-units';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const units = buildReviewUnits(report);

type Box = { x: number; y: number; width: number; height: number };

function spanBoxes(boxes: readonly Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));

  return { x: left, y: top, width: right - left, height: bottom - top };
}

function isInside(point: { x: number; y: number }, box: Box): boolean {
  return point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
}

describe('功能：MR 審核的畫布', () => {
  describe('規則：線不從區塊外面繞', () => {
    it('示範報告的 `/orders/:id/edit` 全部展開，每條線都留在兩端區塊的範圍內', async () => {
      const unit = units.page.find((candidate) => candidate.title === '/orders/:id/edit');
      const structure = unit && buildReviewStructure({
        report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 },
      });
      const graph = structure && buildElkGraph(structure.groups, structure.cards, structure.edges);
      const laid = graph && await new ELK().layout(graph as never);
      const layout = structure && laid && readElkLayout(laid as unknown as ElkNodeJson, structure.groups, structure.cards);
      const boxByRegion = new Map(layout?.regions.filter((box) => !box.level).map((box) => [box.region, box]));
      const regionByCard = new Map(layout?.cards.map((card) => [card.id, card.region]));
      const laidEdges = (structure?.edges ?? []).filter((edge) => !edge.onDemand);
      const escaping = laidEdges.filter((edge) => {
        const ends = [regionByCard.get(edge.source), regionByCard.get(edge.target)].flatMap((region) => (region ? [boxByRegion.get(region)] : [])).filter((box) => box !== undefined);
        const span = spanBoxes(ends);

        return (layout?.routes.get(edge.id) ?? []).some((point) => !isInside(point, span));
      });
      const unrouted = laidEdges.filter((edge) => (layout?.routes.get(edge.id)?.length ?? 0) < 2);

      expect(laidEdges.length).toBeGreaterThan(5);
      expect(unrouted.map((edge) => edge.id)).toEqual([]);
      expect(escaping.map((edge) => edge.id)).toEqual([]);
    }, 30000);
  });

  describe('規則：卡片和區塊不互相蓋住', () => {
    it('上下排列時，同一列並排的區塊不拉寬', () => {
      const sideBySide = [
        { region: 'backend' as const, x: 0, y: 0, width: 1200, height: 400, empty: false },
        { region: 'external' as const, x: 0, y: 500, width: 700, height: 150, empty: false },
        { region: 'database' as const, x: 760, y: 520, width: 440, height: 200, empty: false },
      ];
      const spans = normalizeRegionSpans(sideBySide, 'down').map((box) => [box.region, box.x, box.width, box.y, box.height]);

      expect(spans).toEqual([['backend', 0, 1200, 0, 400], ['external', 0, 700, 500, 220], ['database', 760, 440, 500, 220]]);
    });
  });
});
