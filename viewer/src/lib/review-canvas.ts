import { formatHandle, type CanvasModel, type CardModel, type EdgeModel, type RegionBox } from './card-model';
import { placeCards } from './impact-layout';
import type { GraphNode, ImpactReport } from './report-model';
import type { ReviewChange, ReviewChangeKind } from './review-changes';
import { buildCard, groupCards, type CardContext, type CardDraft } from './review-cards';
import { applyDepth, DEFAULT_REGION_DEPTHS, isDepthRegion, type DepthView, type RegionDepths } from './review-depth';
import { collectLinks, type Link } from './review-links';
import type { ReviewUnit } from './review-units';
import { addStructureCards } from './structure-cards';

export interface ReviewCanvasRequest {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  unit: ReviewUnit;
  enabledPathKeys: ReadonlySet<string>;
  focusedPathKey?: string;
  expandedCards: ReadonlySet<string>;
  openedTables?: readonly string[];
  columnBudget?: number;
  regionDepths?: RegionDepths;
  depthOverrides?: ReadonlyMap<string, boolean>;
}

type ShownCardFinder = (symbolId: string, pathKey: string) => string;

interface LayoutInput {
  view: DepthView;
  links: ReadonlyMap<string, Link>;
  stackedKeys: readonly string[];
  findCard: (symbolId: string) => string;
  findShownCard: ShownCardFinder;
}

interface EdgeInput {
  links: ReadonlyMap<string, Link>;
  drafts: ReadonlyMap<string, CardDraft>;
  findShownCard: ShownCardFinder;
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

function mapChain(symbolIds: readonly string[], findCard: (symbolId: string) => string): string[] {
  return symbolIds.map(findCard).filter((key, index, keys) => index === 0 || keys[index - 1] !== key);
}

function listOutsideChains(input: LayoutInput): string[][] {
  const isOutside = (cardKey: string) => {
    const card = input.view.cards.get(cardKey);

    return card !== undefined && !isDepthRegion(card.region) && !input.stackedKeys.includes(cardKey);
  };

  return [...input.links.values()]
    .filter((link) => isOutside(input.findCard(link.target)))
    .flatMap((link) => [...link.pathKeys].map((pathKey) => [input.findShownCard(link.source, pathKey), input.findCard(link.target)]));
}

function buildEdge(link: Link, pathKey: string, input: EdgeInput): EdgeModel | undefined {
  const source = input.findShownCard(link.source, pathKey);
  const target = input.findShownCard(link.target, pathKey);
  const formatRowHandle = (side: 'in' | 'out', symbolId: string, cardKey: string) => formatHandle(side, input.drafts.get(cardKey)?.memberIds.includes(symbolId) ? symbolId : undefined);
  const focused = input.focusedIds !== undefined && input.focusedIds.has(link.source) && input.focusedIds.has(link.target);

  return source === target ? undefined : {
    id: `${link.source}>${link.target}@${source}>${target}`,
    source,
    target,
    sourceHandle: formatRowHandle('out', link.source, source),
    targetHandle: link.kind === 'external' ? 'in-top' : formatRowHandle('in', link.target, target),
    kind: link.kind,
    focused,
    dimmed: input.focusedIds !== undefined && !focused,
    indirect: link.indirect,
  };
}

function buildEdges(input: EdgeInput): EdgeModel[] {
  const edgesByEnds = new Map<string, EdgeModel>();

  for (const link of input.links.values()) {
    for (const edge of [...link.pathKeys].flatMap((pathKey) => buildEdge(link, pathKey, input) ?? [])) {
      const ends = [edge.source, edge.target, edge.sourceHandle, edge.targetHandle, edge.kind].join('|');

      edgesByEnds.set(ends, edgesByEnds.get(ends)?.focused ? (edgesByEnds.get(ends) ?? edge) : edge);
    }
  }

  return [...edgesByEnds.values()];
}

function markRegionDepths(regions: readonly RegionBox[], depths: RegionDepths, view: DepthView): RegionBox[] {
  return regions.map((box) => (isDepthRegion(box.region) && box.key === undefined && view.deepest[box.region] > 0 ? { ...box, depth: depths[box.region], deepestDepth: view.deepest[box.region] } : box));
}

function placeReviewCards(request: ReviewCanvasRequest, input: LayoutInput): { cards: CardModel[]; regions: RegionBox[] } {
  const { view, links } = input;
  const layout = placeCards({
    chains: [...view.shownChains, ...listOutsideChains(input)],
    classify: (key) => view.cards.get(key)?.region ?? 'backend',
    measureHeight: (key) => view.cards.get(key)?.height ?? 0,
    stackedKeys: input.stackedKeys,
    showStacked: request.report.external_calls !== undefined,
    columnBudget: request.columnBudget,
    findAnchor: (key) => {
      const anchor = [...links.values()].find((link) => link.target === key);

      return anchor && view.resolve(input.findCard(anchor.source));
    },
  });
  const cards = [...view.cards.values()].map((card) => ({ ...card, ...(layout.positions.get(card.id) ?? { x: 0, y: 0 }) }));

  return { cards, regions: markRegionDepths(layout.regions, request.regionDepths ?? DEFAULT_REGION_DEPTHS, view) };
}

export function buildReviewCanvas(request: ReviewCanvasRequest): CanvasModel {
  const nodes = new Map<string, GraphNode>(request.report.graph.nodes.map((node) => [node.id, node]));
  const paths = request.unit.paths.filter((path) => request.enabledPathKeys.has(path.key));
  const links = collectLinks({ report: request.report, changes: request.changes, unit: request.unit, paths });
  const symbolIds = [...paths.flatMap((path) => path.symbolIds), ...[...links.values()].flatMap((link) => [link.source, link.target])];
  const drafts = groupCards(symbolIds, nodes);
  const findCard = (symbolId: string) => [...drafts.values()].find((draft) => draft.identity.key === symbolId || draft.memberIds.includes(symbolId))?.identity.key ?? symbolId;
  const context: CardContext = { ...request, nodes, changeKinds: mapChangeKinds(request.changes), shownSymbols: new Set(symbolIds), focusedIds: collectFocusedIds(links, request.focusedPathKey) };
  const builtCards = new Map<string, CardModel>([...drafts.values()].map((draft) => [draft.identity.key, buildCard(draft, context)]));
  const stackedKeys = [...builtCards.values()].filter((card) => card.kind === 'external').map((card) => card.id);
  const view = applyDepth({
    cards: builtCards, pathChains: paths.map((path) => mapChain(path.symbolIds, findCard)), depths: request.regionDepths ?? DEFAULT_REGION_DEPTHS,
    overrides: request.depthOverrides ?? new Map(), unitKey: request.unit.key,
  });
  const pathIndexes = new Map(paths.map((path, index) => [path.key, index]));
  const findShownCard: ShownCardFinder = (symbolId, pathKey) => view.resolveInChain(pathIndexes.get(pathKey) ?? -1, findCard(symbolId));
  const { cards, regions } = placeReviewCards(request, { view, links, stackedKeys, findCard, findShownCard });
  const edges = buildEdges({ links, drafts, findShownCard, focusedIds: context.focusedIds });

  return addStructureCards({ cards, edges, regions }, request.report, request.openedTables ?? []);
}
