import type { SystemClass } from './architecture';
import { readRawViewData } from './raw/relations';
import type { ViewData as RawViewData } from './raw/view-data';
import type { ViewCard, ViewData, ViewEdge, ViewNode } from './view-data';

interface Lookups {
  nodes: Map<string, ViewNode>;
  cards: Map<string, ViewCard>;
  edges: Map<string, ViewEdge>;
  classes: Map<string, SystemClass>;
  reviewNodes: ViewNode[];
}

const cache = new WeakMap<ViewData, Lookups>();

function listReviewNodeIds(report: RawViewData, edges: ReadonlyMap<string, ViewEdge>): Set<string> {
  const pathIds = report.review.units.flatMap((unit) => unit.paths.flatMap((path) => [
    ...path.symbol_ids,
    ...path.edges.flatMap((edgeId) => {
      const edge = edges.get(edgeId);

      return edge === undefined ? [] : [edge.from, edge.to];
    }),
  ]));
  const changeIds = report.review.changes.flatMap((change) => change.symbol_ids);

  return new Set([...pathIds, ...changeIds, ...report.nodes.filter((node) => node.change !== undefined).map((node) => node.id)]);
}

function buildLookups(report: RawViewData): Lookups {
  const edges = new Map(report.edges.map((edge) => [edge.id, edge]));
  const classes = (report.architecture?.map.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes));
  const reviewIds = listReviewNodeIds(report, edges);

  return {
    nodes: new Map(report.nodes.map((node) => [node.id, node])),
    cards: new Map(report.cards.map((card) => [card.key, card])),
    edges,
    classes: new Map(classes.map((cls) => [cls.key, cls])),
    reviewNodes: report.nodes.filter((node) => reviewIds.has(node.id)),
  };
}

function readLookups(report: ViewData): Lookups {
  const known = cache.get(report);

  if (known !== undefined) {
    return known;
  }

  const built = buildLookups(readRawViewData(report));

  cache.set(report, built);

  return built;
}

export function findNode(report: ViewData, id: string): ViewNode | undefined {
  return readLookups(report).nodes.get(id);
}

export function findCard(report: ViewData, key: string): ViewCard | undefined {
  return readLookups(report).cards.get(key);
}

export function findEdge(report: ViewData, id: string): ViewEdge | undefined {
  return readLookups(report).edges.get(id);
}

export function findClass(report: ViewData, key: string): SystemClass | undefined {
  return readLookups(report).classes.get(key);
}

export interface SymbolEdgePair {
  from: ViewNode;
  to: ViewNode;
  kind: ViewEdge['kind'];
}

export function listReviewNodes(report: ViewData): readonly ViewNode[] {
  return readLookups(report).reviewNodes;
}

export function listNodes(report: ViewData): readonly ViewNode[] {
  return [...readLookups(report).nodes.values()];
}

export function listSymbolEdgesBetween(report: ViewData, fromCards: ReadonlySet<string>, toCards: ReadonlySet<string>): SymbolEdgePair[] {
  const lookups = readLookups(report);
  const pairs: SymbolEdgePair[] = [];

  for (const edge of lookups.edges.values()) {
    const fromNode = lookups.nodes.get(edge.from);
    const toNode = lookups.nodes.get(edge.to);

    if (fromNode !== undefined && toNode !== undefined && fromCards.has(fromNode.card) && toCards.has(toNode.card)) {
      pairs.push({ from: fromNode, to: toNode, kind: edge.kind });
    }
  }

  return pairs;
}
