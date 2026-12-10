import type { BreakEdge, CycleBreak, DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { placeMatrixNames, shortenMatrixName, type MatrixName } from './matrix-names';

export interface CycleMatrixCell {
  from: string;
  to: string;
  edge?: DependencyEdge;
  cut?: BreakEdge;
}

interface CycleMatrixMember {
  id: string;
  name: string;
  short: MatrixName;
}

interface CycleMatrixUser {
  member: CycleMatrixMember;
  cells: CycleMatrixCell[];
}

export interface CycleMatrix {
  members: CycleMatrixMember[];
  users: CycleMatrixUser[];
  prefix: string;
  nameWidth: number;
}

export const MATRIX_CELL = 34;
export const MATRIX_INDEX_WIDTH = 24;
export const MATRIX_CAPTION = 38;
const NAME_FIT = { font: 12, padding: MATRIX_INDEX_WIDTH + 12, minWidth: 120, maxWidth: 220 };
export const MATRIX_PADDING = 8;
export const MATRIX_GAP = 32;

export function measureMatrixSize(matrix: CycleMatrix): { width: number; height: number } {
  const count = matrix.members.length;

  return { width: 2 * MATRIX_PADDING + matrix.nameWidth + count * MATRIX_CELL, height: 2 * MATRIX_PADDING + MATRIX_CAPTION + (count + 1) * MATRIX_CELL };
}

export function buildCycleMatrix(members: readonly DependencyUnit[], edges: readonly DependencyEdge[], cycleBreak?: CycleBreak): CycleMatrix {
  const memberIds = new Set(members.map((unit) => unit.id));
  const edgesByPair = new Map(edges.filter((edge) => memberIds.has(edge.from) && memberIds.has(edge.to)).map((edge) => [`${edge.from}->${edge.to}`, edge]));
  const cutsByPair = new Map((cycleBreak?.edges ?? []).map((cut) => [`${cut.from}->${cut.to}`, cut]));
  const createCell = (from: string, to: string): CycleMatrixCell => ({ from, to, edge: from === to ? undefined : edgesByPair.get(`${from}->${to}`), cut: cutsByPair.get(`${from}->${to}`) });
  const names = placeMatrixNames(members, NAME_FIT);
  const createMember = (unit: DependencyUnit): CycleMatrixMember => ({ id: unit.id, name: unit.name, short: names.namesById.get(unit.id) ?? shortenMatrixName(unit.name, '') });

  return {
    members: members.map(createMember),
    users: members.map((from) => ({ member: createMember(from), cells: members.map((to) => createCell(from.id, to.id)) })),
    prefix: names.prefix,
    nameWidth: names.width,
  };
}
