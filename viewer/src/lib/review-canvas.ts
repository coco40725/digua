import { formatHandle, type CanvasModel, type CardModel, type EdgeModel } from './card-model';
import { placeCards } from './impact-layout';
import type { GraphNode, ImpactReport } from './report-model';
import type { ReviewChange, ReviewChangeKind } from './review-changes';
import { buildCard, groupCards, type CardContext, type CardDraft } from './review-cards';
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

function buildEdges(links: ReadonlyMap<string, Link>, drafts: ReadonlyMap<string, CardDraft>, findCard: (symbolId: string) => string, focusedIds: ReadonlySet<string> | undefined): EdgeModel[] {
  const formatRowHandle = (side: 'in' | 'out', symbolId: string) => formatHandle(side, drafts.get(findCard(symbolId))?.memberIds.includes(symbolId) ? symbolId : undefined);

  return [...links.values()]
    .filter((link) => findCard(link.source) !== findCard(link.target))
    .map((link) => {
      const focused = focusedIds !== undefined && focusedIds.has(link.source) && focusedIds.has(link.target);

      return {
        id: `${link.source}>${link.target}`,
        source: findCard(link.source),
        target: findCard(link.target),
        sourceHandle: formatRowHandle('out', link.source),
        targetHandle: link.kind === 'external' ? 'in-top' : formatRowHandle('in', link.target),
        kind: link.kind,
        focused,
        dimmed: focusedIds !== undefined && !focused,
        indirect: link.indirect,
      };
    });
}

export function buildReviewCanvas(request: ReviewCanvasRequest): CanvasModel {
  const nodes = new Map<string, GraphNode>(request.report.graph.nodes.map((node) => [node.id, node]));
  const paths = request.unit.paths.filter((path) => request.enabledPathKeys.has(path.key));
  const links = collectLinks({ report: request.report, changes: request.changes, unit: request.unit, paths });
  const symbolIds = [...paths.flatMap((path) => path.symbolIds), ...[...links.values()].flatMap((link) => [link.source, link.target])];
  const drafts = groupCards(symbolIds, nodes);
  const findCard = (symbolId: string) => [...drafts.values()].find((draft) => draft.identity.key === symbolId || draft.memberIds.includes(symbolId))?.identity.key ?? symbolId;
  const focusedIds = collectFocusedIds(links, request.focusedPathKey);
  const context: CardContext = { ...request, nodes, changeKinds: mapChangeKinds(request.changes), shownSymbols: new Set(symbolIds), focusedIds };
  const cards = new Map<string, CardModel>([...drafts.values()].map((draft) => [draft.identity.key, buildCard(draft, context)]));
  const stackedKeys = [...cards.values()].filter((card) => card.kind === 'external').map((card) => card.id);
  const layout = placeCards({
    chains: [...paths.map((path) => mapChain(path.symbolIds, findCard)), ...[...links.values()].map((link) => [findCard(link.source), findCard(link.target)]).filter(([, target]) => !stackedKeys.includes(target ?? ''))],
    classify: (key) => cards.get(key)?.region ?? 'backend',
    measureHeight: (key) => cards.get(key)?.height ?? 0,
    stackedKeys,
    showStacked: request.report.external_calls !== undefined,
    findAnchor: (key) => {
      const anchor = [...links.values()].find((link) => link.target === key);

      return anchor && findCard(anchor.source);
    },
  });
  const placed = [...cards.values()].map((card) => ({ ...card, ...(layout.positions.get(card.id) ?? { x: 0, y: 0 }) }));

  return addStructureCards({ cards: placed, edges: buildEdges(links, drafts, findCard, focusedIds), regions: layout.regions }, request.report, request.openedTables ?? []);
}
