import type { BreakEdge, CycleBreak, DependencyEdge, DependencyUnit } from '../view-data/architecture';

export interface CycleMatrixCell {
  from: string;
  to: string;
  edge?: DependencyEdge;
  cut?: BreakEdge;
}

interface CycleMatrixMember {
  id: string;
  name: string;
}

interface CycleMatrixUser {
  member: CycleMatrixMember;
  cells: CycleMatrixCell[];
}

export interface CycleMatrix {
  members: CycleMatrixMember[];
  users: CycleMatrixUser[];
}

export const MATRIX_CELL = 34;
export const MATRIX_NAME_WIDTH = 132;
export const MATRIX_CAPTION = 24;
export const MATRIX_PADDING = 8;
export const MATRIX_GAP = 32;

export function measureMatrixSize(count: number): { width: number; height: number } {
  return { width: 2 * MATRIX_PADDING + MATRIX_NAME_WIDTH + count * MATRIX_CELL, height: 2 * MATRIX_PADDING + MATRIX_CAPTION + (count + 1) * MATRIX_CELL };
}

export function buildCycleMatrix(members: readonly DependencyUnit[], edges: readonly DependencyEdge[], cycleBreak?: CycleBreak): CycleMatrix {
  const memberIds = new Set(members.map((unit) => unit.id));
  const edgesByPair = new Map(edges.filter((edge) => memberIds.has(edge.from) && memberIds.has(edge.to)).map((edge) => [`${edge.from}->${edge.to}`, edge]));
  const cutsByPair = new Map((cycleBreak?.edges ?? []).map((cut) => [`${cut.from}->${cut.to}`, cut]));
  const createCell = (from: string, to: string): CycleMatrixCell => ({ from, to, edge: from === to ? undefined : edgesByPair.get(`${from}->${to}`), cut: cutsByPair.get(`${from}->${to}`) });

  return {
    members: members.map((unit) => ({ id: unit.id, name: unit.name })),
    users: members.map((from) => ({ member: { id: from.id, name: from.name }, cells: members.map((to) => createCell(from.id, to.id)) })),
  };
}
