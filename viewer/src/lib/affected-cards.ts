import { resolveCard } from './card-keys';
import type { GraphNode, ImpactReport } from './report-model';
import type { ReviewChange } from './review-changes';

export interface AffectedCards {
  changed: Set<string>;
  reached: Set<string>;
  reachedSymbols: Set<string>;
}

export function collectAffectedCards(report: ImpactReport, changes: readonly ReviewChange[]): AffectedCards {
  const nodes = new Map<string, GraphNode>(report.graph.nodes.map((node) => [node.id, node]));
  const findCard = (symbolId: string) => resolveCard(symbolId, nodes.get(symbolId)).key;
  const changedSymbols = changes.flatMap((change) => change.symbolIds);
  const reachedSymbols = new Set([...changedSymbols, ...changes.flatMap((change) => change.entrypoints.flatMap((entrypoint) => entrypoint.path))]);

  return { changed: new Set(changedSymbols.map(findCard)), reached: new Set([...reachedSymbols].map(findCard)), reachedSymbols };
}
