import { formatHandle, type CardModel, type EdgeModel, type RegionBox } from './card-model';
import type { Arrangement } from './elk-variants';
import type { LayoutGroup } from './layout-groups';
import { REGION_LABELS, REGION_ORDER } from './regions';
import type { GraphNode, ImpactReport } from './report-model';
import type { ReviewChange, ReviewChangeKind } from './review-changes';
import { buildCard, groupCards, type CardContext, type CardDraft } from './review-cards';
import { applyDepth, DEFAULT_REGION_DEPTHS, isDepthRegion, type CardEdge, type DepthRegion, type DepthView, type RegionDepths } from './review-depth';
import { collectLinks, type Link } from './review-links';
import type { ReviewUnit } from './review-units';
import { markTableEdges } from './table-edges';

export interface ReviewCanvasRequest {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  unit: ReviewUnit;
  enabledPathKeys: ReadonlySet<string>;
  focusedPathKey?: string;
  expandedCards: ReadonlySet<string>;
  regionDepths?: RegionDepths;
  depthOverrides?: ReadonlyMap<string, boolean>;
}

export interface ReviewStructure {
  groups: LayoutGroup[];
  cards: CardModel[];
  edges: EdgeModel[];
  deepest: Record<DepthRegion, number>;
}

interface EdgeInput {
  drafts: ReadonlyMap<string, CardDraft>;
  findCard: (symbolId: string) => string;
  view: DepthView;
  focusedIds: ReadonlySet<string> | undefined;
}

function mapChangeKinds(changes: readonly ReviewChange[]): Map<string, ReviewChangeKind> {
  return new Map(changes.flatMap((change) => change.symbolIds.map((symbolId) => [symbolId, change.kind] as const)));
}

function collectFocusedIds(links: ReadonlyMap<string, Link>, focusedPathKey: string | undefined): Set<string> | undefined {
  if (focusedPathKey === undefined) {
    return undefined;
  }

  return new Set([...links.values()].filter((link) => link.pathKeys.has(focusedPathKey)).flatMap((link) => [link.source, link.target]));
}

function mapCardKeys(drafts: ReadonlyMap<string, CardDraft>): Map<string, string> {
  return new Map([...drafts.values()].flatMap((draft) => [draft.identity.key, ...draft.memberIds].map((symbolId) => [symbolId, draft.identity.key] as const)));
}

function listCardEdges(links: ReadonlyMap<string, Link>, findCard: (symbolId: string) => string): CardEdge[] {
  const cardEdges = [...links.values()].map((link): CardEdge => [findCard(link.source), findCard(link.target)]);

  return [...new Map(cardEdges.filter(([source, target]) => source !== target).map((edge) => [edge.join('>'), edge])).values()];
}

function isInternalHiddenLink(source: string, target: string, input: EdgeInput): boolean {
  return input.view.isHidden(source) && input.view.isHidden(target) && input.drafts.get(source)?.region === input.drafts.get(target)?.region;
}

function buildLinkEdges(link: Link, input: EdgeInput): EdgeModel[] {
  const source = input.findCard(link.source);
  const target = input.findCard(link.target);
  const focused = input.focusedIds !== undefined && input.focusedIds.has(link.source) && input.focusedIds.has(link.target);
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
    focused,
    dimmed: input.focusedIds !== undefined && !focused,
    indirect: link.indirect,
  })));
}

function buildEdges(links: ReadonlyMap<string, Link>, input: EdgeInput): EdgeModel[] {
  const edgesByEnds = new Map<string, EdgeModel>();

  for (const edge of [...links.values()].flatMap((link) => buildLinkEdges(link, input))) {
    const ends = [edge.source, edge.target, edge.sourceHandle, edge.targetHandle, edge.kind].join('|');
    const known = edgesByEnds.get(ends);

    edgesByEnds.set(ends, known?.focused ? known : edge);
  }

  return [...edgesByEnds.values()];
}

function buildRegionGroups(cards: readonly CardModel[]): LayoutGroup[] {
  return REGION_ORDER.map((region) => ({
    id: `group:${region}`,
    region,
    label: REGION_LABELS[region],
    level: 0,
    children: cards.filter((card) => card.region === region).map((card) => card.id),
  }));
}

export function normalizeRegionSpans(regions: readonly RegionBox[], arrangement: Arrangement | undefined): RegionBox[] {
  const topLevel = regions.filter((box) => !box.level && !box.empty);
  const top = Math.min(...topLevel.map((box) => box.y));
  const bottom = Math.max(...topLevel.map((box) => box.y + box.height));
  const left = Math.min(...topLevel.map((box) => box.x));
  const right = Math.max(...topLevel.map((box) => box.x + box.width));
  const expandBox = (box: RegionBox): RegionBox => (arrangement === 'down' ? { ...box, x: left, width: right - left } : { ...box, y: top, height: bottom - top });

  if (arrangement !== 'right' && arrangement !== 'down') {
    return [...regions];
  }

  return regions.map((box) => (topLevel.includes(box) ? expandBox(box) : box));
}

export function markRegionDepths(regions: readonly RegionBox[], depths: RegionDepths | undefined, deepest: Record<DepthRegion, number>): RegionBox[] {
  const shownDepths = depths ?? DEFAULT_REGION_DEPTHS;

  return regions.map((box) => (isDepthRegion(box.region) && !box.level && deepest[box.region] > 0 ? { ...box, depth: shownDepths[box.region], deepestDepth: deepest[box.region] } : box));
}

export function buildReviewStructure(request: ReviewCanvasRequest): ReviewStructure {
  const nodes = new Map<string, GraphNode>(request.report.graph.nodes.map((node) => [node.id, node]));
  const paths = request.unit.paths.filter((path) => request.enabledPathKeys.has(path.key));
  const links = collectLinks({ report: request.report, changes: request.changes, unit: request.unit, paths });
  const symbolIds = [...paths.flatMap((path) => path.symbolIds), ...[...links.values()].flatMap((link) => [link.source, link.target])];
  const drafts = groupCards(symbolIds, nodes);
  const cardKeys = mapCardKeys(drafts);
  const findCard = (symbolId: string) => cardKeys.get(symbolId) ?? symbolId;
  const context: CardContext = { ...request, nodes, changeKinds: mapChangeKinds(request.changes), shownSymbols: new Set(symbolIds), focusedIds: collectFocusedIds(links, request.focusedPathKey) };
  const builtCards = new Map<string, CardModel>([...drafts.values()].map((draft) => [draft.identity.key, buildCard(draft, context)]));
  const view = applyDepth({
    cards: builtCards, cardEdges: listCardEdges(links, findCard), depths: request.regionDepths ?? DEFAULT_REGION_DEPTHS,
    overrides: request.depthOverrides ?? new Map(), unitKey: request.unit.key,
  });
  const marked = markTableEdges([...view.cards.values()], buildEdges(links, { drafts, findCard, view, focusedIds: context.focusedIds }));

  return { groups: buildRegionGroups(marked.cards), cards: marked.cards, edges: marked.edges, deepest: view.deepest };
}
