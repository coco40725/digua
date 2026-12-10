import { buildElkGraph, type ElkNodeJson } from './elk-graph';
import type { LayoutStructure } from '../view-data/layout-groups';

export type Arrangement = 'right' | 'down' | 'wrap';

export interface ElkVariant {
  arrangement: Arrangement;
  graph: ElkNodeJson;
}

export interface LaidOutVariant {
  arrangement: Arrangement;
  root: ElkNodeJson;
}

function extendRootOptions(graph: ElkNodeJson, options: Record<string, string>): ElkNodeJson {
  return { ...graph, layoutOptions: { ...graph.layoutOptions, ...options } };
}

export function listReviewVariants(structure: LayoutStructure, aspectRatio: number): ElkVariant[] {
  const graph = buildElkGraph(structure.groups, structure.cards, structure.edges);

  return [
    { arrangement: 'right', graph },
    { arrangement: 'down', graph: extendRootOptions(graph, { 'elk.direction': 'DOWN' }) },
    { arrangement: 'wrap', graph: extendRootOptions(graph, { 'elk.layered.wrapping.strategy': 'SINGLE_EDGE', 'elk.aspectRatio': aspectRatio.toFixed(2) }) },
  ];
}

export function listFocusVariants(structure: LayoutStructure): ElkVariant[] {
  return [{ arrangement: 'right', graph: buildElkGraph(structure.groups, structure.cards, structure.edges) }];
}

function measureMismatch(root: ElkNodeJson, aspectRatio: number): number {
  const ratio = (root.width ?? 1) / Math.max(root.height ?? 1, 1);

  return Math.abs(Math.log(ratio / aspectRatio));
}

export function selectClosestVariant(variants: readonly LaidOutVariant[], aspectRatio: number): LaidOutVariant | undefined {
  return [...variants].sort((left, right) => measureMismatch(left.root, aspectRatio) - measureMismatch(right.root, aspectRatio))[0];
}
