import { buildElkGraph, type ElkNodeJson } from './elk-graph';
import type { LayoutStructure } from '../view-data/layout-groups';

export type Arrangement = 'right' | 'down' | 'wrap' | 'pack';

export interface ElkVariant {
  arrangement: Arrangement;
  graph: ElkNodeJson;
}

export interface LaidOutVariant {
  arrangement: Arrangement;
  root: ElkNodeJson;
}

const PACKING_OPTIONS: Record<string, string> = { 'elk.algorithm': 'rectpacking', 'elk.hierarchyHandling': 'SEPARATE_CHILDREN', 'elk.spacing.nodeNode': '40' };

function extendRootOptions(graph: ElkNodeJson, options: Record<string, string>): ElkNodeJson {
  return { ...graph, layoutOptions: { ...graph.layoutOptions, ...options } };
}

function applyPacking(node: ElkNodeJson, aspectRatio: number): ElkNodeJson {
  if (node.children === undefined || node.children.length === 0) {
    return node;
  }

  return {
    ...node,
    layoutOptions: { ...node.layoutOptions, ...PACKING_OPTIONS, 'elk.aspectRatio': aspectRatio.toFixed(2) },
    children: node.children.map((child) => applyPacking(child, aspectRatio)),
  };
}

export function listReviewVariants(structure: LayoutStructure, aspectRatio: number): ElkVariant[] {
  const graph = buildElkGraph(structure.groups, structure.cards, structure.edges);

  return [
    { arrangement: 'right', graph },
    { arrangement: 'down', graph: extendRootOptions(graph, { 'elk.direction': 'DOWN' }) },
    { arrangement: 'wrap', graph: extendRootOptions(graph, { 'elk.layered.wrapping.strategy': 'SINGLE_EDGE', 'elk.aspectRatio': aspectRatio.toFixed(2) }) },
  ];
}

export function listPackedVariants(structure: LayoutStructure, aspectRatio: number): ElkVariant[] {
  return [{ arrangement: 'pack', graph: applyPacking(buildElkGraph(structure.groups, structure.cards, structure.edges), aspectRatio) }];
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
