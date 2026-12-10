import { splitDependencyBoundary, type BoundaryItem } from '../filter/dependency-boundary';
import type { DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import type { BreakEdge, DependencyEdge } from '../view-data/architecture';
import { describeBoundaryName } from './boundary-layout';
import { placeMatrixNames, shortenMatrixName, type MatrixName, type MatrixNames } from './matrix-names';

type MatrixTone = 'plain' | 'cycle' | 'cut' | 'violation' | 'outside';
export type MatrixStep = 'left' | 'right' | 'up' | 'down';

export interface MatrixHeader {
  id: string;
  index: number;
  label: string;
  name: MatrixName;
  card?: DependencyCard;
  item?: BoundaryItem;
}

export interface MatrixCell {
  key: string;
  row: number;
  column: number;
  edge: DependencyEdge;
  tone: MatrixTone;
  cut?: BreakEdge;
}

export interface DependencyMatrix {
  rowHeaders: MatrixHeader[];
  columnHeaders: MatrixHeader[];
  insideCount: number;
  cells: MatrixCell[];
  prefix: string;
  rowHeight: number;
  rowHeaderWidth: number;
}

export const MATRIX_GRID = { cell: 24, row: 22, tallRow: 34, columnHeader: 28, nameFont: 12, labelWidth: 34, minName: 140, maxName: 300 } as const;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function formatOutsideLabel(position: number): string {
  const letter = ALPHABET[position % ALPHABET.length] ?? '';

  return position < ALPHABET.length ? letter : `${formatOutsideLabel(Math.floor(position / ALPHABET.length) - 1)}${letter}`;
}

function describeTone(edge: DependencyEdge, isInside: boolean, cut: BreakEdge | undefined): MatrixTone {
  if (edge.violation === true) {
    return 'violation';
  }

  if (cut !== undefined || edge.upward === true) {
    return 'cut';
  }

  if (edge.in_cycle === true) {
    return 'cycle';
  }

  return isInside ? 'plain' : 'outside';
}

function listHeaders(cards: readonly DependencyCard[], outsideItems: readonly BoundaryItem[], namesById: ReadonlyMap<string, MatrixName>): MatrixHeader[] {
  const inside = cards.map((card, index) => ({ id: card.unit.id, index, label: String(index + 1), name: namesById.get(card.unit.id) ?? shortenMatrixName(card.unit.name, ''), card }));
  const outside = outsideItems.map((item, position) => ({ id: item.id, index: cards.length + position, label: formatOutsideLabel(position), name: namesById.get(`outside:${item.id}`) ?? shortenMatrixName(describeBoundaryName(item), ''), item }));

  return [...inside, ...outside];
}

function placeRowNames(cards: readonly DependencyCard[], outsideItems: readonly BoundaryItem[]): MatrixNames {
  const entries = [...cards.map((card) => ({ id: card.unit.id, name: card.unit.name })), ...outsideItems.map((item) => ({ id: `outside:${item.id}`, name: describeBoundaryName(item) }))];

  return placeMatrixNames(entries, { font: MATRIX_GRID.nameFont, padding: MATRIX_GRID.labelWidth + 24, minWidth: MATRIX_GRID.minName, maxWidth: MATRIX_GRID.maxName }, cards.length);
}

export function buildDependencyMatrix(level: DependencyLevelView): DependencyMatrix {
  const cards = [...level.cards].sort((one, other) => one.order - other.order);
  const boundary = splitDependencyBoundary(level);
  const names = placeRowNames(cards, boundary.users);
  const rowHeaders = listHeaders(cards, boundary.users, names.namesById);
  const columnHeaders = listHeaders(cards, boundary.used, names.namesById);
  const rowIndex = new Map(rowHeaders.map((header) => [header.id, header.index]));
  const columnIndex = new Map(columnHeaders.map((header) => [header.id, header.index]));
  const cutsByPair = new Map(level.cycleBreaks.flatMap((cycleBreak) => cycleBreak.edges).map((cut) => [`${cut.from}->${cut.to}`, cut]));
  const cells = level.edges.flatMap((edge): MatrixCell[] => {
    const row = rowIndex.get(edge.from);
    const column = columnIndex.get(edge.to);
    const key = `${edge.from}->${edge.to}`;
    const cut = cutsByPair.get(key);

    return row === undefined || column === undefined ? [] : [{ key, row, column, edge, cut, tone: describeTone(edge, row < cards.length && column < cards.length, cut) }];
  });

  const sortedCells = cells.sort((one, other) => one.row - other.row || one.column - other.column);

  return { rowHeaders, columnHeaders, insideCount: cards.length, cells: sortedCells, prefix: names.prefix, rowHeight: names.lines === 2 ? MATRIX_GRID.tallRow : MATRIX_GRID.row, rowHeaderWidth: names.width };
}

const STEP_AXES: Readonly<Record<MatrixStep, { along: 'row' | 'column'; across: 'row' | 'column'; sign: number }>> = {
  right: { along: 'row', across: 'column', sign: 1 },
  left: { along: 'row', across: 'column', sign: -1 },
  down: { along: 'column', across: 'row', sign: 1 },
  up: { along: 'column', across: 'row', sign: -1 },
};

export function findNextCell(cells: readonly MatrixCell[], current: MatrixCell, step: MatrixStep): MatrixCell | undefined {
  const { along, across, sign } = STEP_AXES[step];
  const ahead = cells.filter((cell) => cell[along] === current[along] && Math.sign(cell[across] - current[across]) === sign);
  const nearest = ahead.sort((one, other) => Math.abs(one[across] - current[across]) - Math.abs(other[across] - current[across]))[0];
  const position = cells.indexOf(current);

  return nearest ?? cells[position + sign];
}
