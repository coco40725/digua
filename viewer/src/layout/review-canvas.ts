import { formatHandle, type CardModel, type EdgeModel, type RegionBox } from '../view-data/card-model';
import type { Arrangement } from './elk-variants';
import type { LayoutGroup } from '../view-data/layout-groups';
import type { ViewData } from '../view-data/view-data';
import type { ReviewChange, ReviewChangeKind } from '../view-data/review-changes';
import { buildCard, groupCards, type CardContext, type CardDraft } from './review-cards';
import { applyDepth, DEFAULT_REGION_DEPTHS, type DepthView, type RegionDepths } from '../filter/review-depth';
import type { CardEdge } from '../filter/card-reveals';
import { listCollapseCards, mergeCollapseLinks } from '../view-data/collapse-links';
import { collectLinks, type Link } from '../view-data/review-links';
import type { ImpactPath, ReviewUnit } from '../view-data/review-units';
import { mapCardNeighbors, type CardNeighbors } from '../view-data/card-neighbors';
import { markTableEdges } from './table-edges';
import { buildDepthFrames } from './depth-frames';
import { mapClassProjects } from '../view-data/folder-tree';

export interface ReviewCanvasRequest {
  report: ViewData;
  changes: readonly ReviewChange[];
  unit: ReviewUnit;
  enabledPathKeys: ReadonlySet<string>;
  expandedCards: ReadonlySet<string>;
  depthOverrides?: ReadonlyMap<string, boolean>;
  regionDepths?: RegionDepths;
  changesOnly?: boolean;
  pins?: ReadonlyMap<string, string>;
}

export interface ReviewStructure {
  groups: LayoutGroup[];
  cards: CardModel[];
  edges: EdgeModel[];
  hiddenCount: number;
  neighbors: Map<string, CardNeighbors>;
}

interface EdgeInput {
  drafts: ReadonlyMap<string, CardDraft>;
  findCard: (symbolId: string) => string;
  view: DepthView;
}

function mapChangeKinds(changes: readonly ReviewChange[]): Map<string, ReviewChangeKind> {
  return new Map(changes.flatMap((change) => change.symbolIds.map((symbolId) => [symbolId, change.kind] as const)));
}

function mapCardKeys(drafts: ReadonlyMap<string, CardDraft>): Map<string, string> {
  return new Map([...drafts.values()].flatMap((draft) => [draft.identity.key, ...draft.memberIds].map((symbolId) => [symbolId, draft.identity.key] as const)));
}

function listCardEdges(links: ReadonlyMap<string, Link>, findCard: (symbolId: string) => string): CardEdge[] {
  const edgesByKey = new Map<string, CardEdge>();

  for (const link of links.values()) {
    const source = findCard(link.source);
    const target = findCard(link.target);
    const key = `${source}>${target}`;
    const known = edgesByKey.get(key);

    if (source !== target) {
      edgesByKey.set(key, [source, target, link.offChange && (known?.[2] ?? true)]);
    }
  }

  return [...edgesByKey.values()];
}

function isInternalHiddenLink(source: string, target: string, input: EdgeInput): boolean {
  return input.view.isHidden(source) && input.view.isHidden(target) && input.drafts.get(source)?.region === input.drafts.get(target)?.region;
}

function buildLinkEdges(link: Link, input: EdgeInput): EdgeModel[] {
  const source = input.findCard(link.source);
  const target = input.findCard(link.target);
  const formatRowHandle = (side: 'in' | 'out', symbolId: string, cardKey: string) => formatHandle(side, input.drafts.get(cardKey)?.memberIds.includes(symbolId) ? symbolId : undefined);

  if (isInternalHiddenLink(source, target, input)) {
    return [];
  }

  return input.view.resolve(source).flatMap((shownSource) => input.view.resolve(target).filter((shownTarget) => shownTarget !== shownSource).map((shownTarget) => ({
    id: `${link.source}>${link.target}@${shownSource}>${shownTarget}`,
    source: shownSource,
    target: shownTarget,
    sourceHandle: formatRowHandle('out', link.source, shownSource),
    targetHandle: link.kind === 'requests' ? formatHandle('in', undefined) : formatRowHandle('in', link.target, shownTarget),
    kind: link.kind,
    focused: false,
    dimmed: false,
    indirect: link.indirect,
    offChange: link.offChange,
    foldedSource: shownSource !== source,
    foldedTarget: shownTarget !== target,
  })));
}

function mergeEdgeFlags(known: EdgeModel, added: EdgeModel): EdgeModel {
  return {
    ...known,
    offChange: known.offChange === true && added.offChange === true,
    foldedSource: known.foldedSource === true && added.foldedSource === true,
    foldedTarget: known.foldedTarget === true && added.foldedTarget === true,
  };
}

function buildEdges(links: ReadonlyMap<string, Link>, input: EdgeInput): EdgeModel[] {
  const edgesByEnds = new Map<string, EdgeModel>();

  for (const edge of [...links.values()].flatMap((link) => buildLinkEdges(link, input))) {
    const ends = [edge.source, edge.target, edge.sourceHandle, edge.targetHandle, edge.kind].join('|');
    const known = edgesByEnds.get(ends);

    edgesByEnds.set(ends, known === undefined ? edge : mergeEdgeFlags(known, edge));
  }

  return [...edgesByEnds.values()];
}

type SpanAxis = { position: 'x' | 'y'; size: 'width' | 'height' };

const HORIZONTAL: SpanAxis = { position: 'x', size: 'width' };
const VERTICAL: SpanAxis = { position: 'y', size: 'height' };

function measureSpan(boxes: readonly RegionBox[], axis: SpanAxis): { start: number; end: number } {
  return { start: Math.min(...boxes.map((box) => box[axis.position])), end: Math.max(...boxes.map((box) => box[axis.position] + box[axis.size])) };
}

function groupLanes(boxes: readonly RegionBox[], along: SpanAxis): RegionBox[][] {
  const lanes: RegionBox[][] = [];
  let laneEnd = Number.NEGATIVE_INFINITY;

  for (const box of [...boxes].sort((left, right) => left[along.position] - right[along.position])) {
    const lane = lanes.at(-1);
    const isSharing = lane !== undefined && box[along.position] < laneEnd;

    if (isSharing) {
      lane.push(box);
    } else {
      lanes.push([box]);
    }

    laneEnd = isSharing ? Math.max(laneEnd, box[along.position] + box[along.size]) : box[along.position] + box[along.size];
  }

  return lanes;
}

function stretchLane(lane: readonly RegionBox[], along: SpanAxis, across: SpanAxis, whole: { start: number; end: number }): Map<RegionBox, RegionBox> {
  const target = lane.length === 1 ? across : along;
  const span = lane.length === 1 ? whole : measureSpan(lane, along);

  return new Map(lane.map((box) => [box, { ...box, [target.position]: span.start, [target.size]: span.end - span.start }]));
}

export function normalizeRegionSpans(regions: readonly RegionBox[], arrangement: Arrangement | undefined): RegionBox[] {
  if (arrangement !== 'right' && arrangement !== 'down') {
    return [...regions];
  }

  const [along, across] = arrangement === 'down' ? [VERTICAL, HORIZONTAL] : [HORIZONTAL, VERTICAL];
  const topLevel = regions.filter((box) => !box.level && !box.empty);
  const whole = measureSpan(topLevel, across);
  const spanned = new Map(groupLanes(topLevel, along).flatMap((lane) => [...stretchLane(lane, along, across, whole)]));

  return regions.map((box) => spanned.get(box) ?? box);
}

function mergeCardDepths(paths: readonly ImpactPath[]): Map<string, number> {
  const depths = new Map<string, number>();

  for (const [card, depth] of paths.flatMap((path) => Object.entries(path.cardDepths ?? {}))) {
    depths.set(card, Math.min(depth, depths.get(card) ?? depth));
  }

  return depths;
}

export function buildReviewStructure(request: ReviewCanvasRequest): ReviewStructure {
  const paths = request.unit.paths.filter((path) => request.enabledPathKeys.has(path.key));
  const links = collectLinks(paths);
  const symbolIds = [...paths.flatMap((path) => path.symbolIds), ...[...links.values()].flatMap((link) => [link.source, link.target])];
  const drafts = groupCards(symbolIds, request.report);
  const cardKeys = mapCardKeys(drafts);
  const findCard = (symbolId: string) => cardKeys.get(symbolId) ?? symbolId;
  const context: CardContext = { ...request, changeKinds: mapChangeKinds(request.changes), shownSymbols: new Set(symbolIds) };
  const builtCards = new Map<string, CardModel>([...drafts.values()].map((draft) => [draft.identity.key, buildCard(draft, context)]));
  const cardEdges = listCardEdges(links, findCard);
  const view = applyDepth({
    cards: builtCards, links: mergeCollapseLinks(paths.map(listCollapseCards)), cardDepths: mergeCardDepths(paths), anchors: new Set(paths.flatMap((path) => path.anchorCards ?? [])),
    depths: request.regionDepths ?? DEFAULT_REGION_DEPTHS,
    overrides: request.depthOverrides ?? new Map(), unitKey: request.unit.key,
    changesOnly: request.changesOnly, pins: [...(request.pins ?? [])].map(([key, ownerId]) => ({ key, owner: findCard(ownerId) })),
  });
  const marked = markTableEdges([...view.cards.values()], buildEdges(links, { drafts, findCard, view }));
  const framed = buildDepthFrames({ cards: marked.cards, view, overrides: request.depthOverrides ?? new Map(), unitKey: request.unit.key, projectByCard: mapClassProjects(request.report) });

  return { groups: framed.groups, cards: framed.cards, edges: marked.edges, hiddenCount: view.hiddenCount, neighbors: mapCardNeighbors(cardEdges, builtCards) };
}
