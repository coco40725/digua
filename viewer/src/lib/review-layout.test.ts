import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { buildElkGraph, type ElkNodeJson } from './elk-graph';
import { readElkLayout } from './elk-result';
import { parseReport } from './parse-report';
import { buildReviewStructure, normalizeRegionSpans } from './review-canvas';
import { mergeSignatureChanges } from './review-changes';
import { buildReviewUnits } from './review-units';

const report = parseReport(demoText);
const changes = mergeSignatureChanges(report);
const units = buildReviewUnits(report, changes);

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

describe('MR 頁的排版', () => {
  it('每條線都由 ELK 排路線，轉折點都在它兩端所在區塊合起來的範圍內，不會從框外繞', async () => {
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

  const boxes = [
    { region: 'frontend' as const, x: 0, y: 40, width: 300, height: 200, empty: false },
    { region: 'backend' as const, x: 400, y: 0, width: 500, height: 900, empty: false },
    { region: 'database' as const, x: 800, y: 0, width: 120, height: 110, empty: true },
  ];

  it('左到右排時，頂層的區塊拉成一樣高，跨區的線走在等高的欄位之間', () => {
    expect(normalizeRegionSpans(boxes, 'right').map((box) => [box.y, box.height])).toEqual([[0, 900], [0, 900], [0, 110]]);
  });

  it('上到下排時改成拉成一樣寬，折排或打包時維持原樣', () => {
    expect(normalizeRegionSpans(boxes, 'down').map((box) => [box.x, box.width])).toEqual([[0, 900], [0, 900], [800, 120]]);
    expect(normalizeRegionSpans(boxes, 'wrap')).toEqual(boxes);
  });
});
