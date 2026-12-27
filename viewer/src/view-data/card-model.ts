import type { CardNeighbors } from './card-neighbors';
import type { CardShape, IconName } from './card-icons';
import type { Region } from './regions';

export type ChangeTone = 'added' | 'modified' | 'removed';
export type RowTone = ChangeTone | 'changed' | 'write' | 'read' | 'plain' | 'outside';

export interface CardRow {
  id: string;
  label: string;
  note: string;
  tone: RowTone;
  dimmed: boolean;
  indent?: boolean;
  hint?: string;
  icon?: IconName;
  signature?: string;
}

export interface DepthToggle {
  key: string;
  open: boolean;
  label: string;
  hint: string;
  changed: boolean;
  openKeys?: string[];
}

interface SkippedTag {
  label: string;
  key: string;
  count: number;
}

export interface CardModel {
  id: string;
  kind: CardShape;
  title: string;
  titleHint?: string;
  tag: string;
  detail: string;
  region: Region;
  members: CardRow[];
  footer: string[];
  changed: boolean;
  changeTone?: ChangeTone;
  location?: string;
  dimmed: boolean;
  dashed: boolean;
  expandable: boolean;
  expanded: boolean;
  moreLabel?: string;
  depthToggle?: DepthToggle;
  skipped?: SkippedTag;
  stepToggle?: string;
  revealed?: boolean;
  mapTarget?: string;
  kindIcon?: IconName | null;
  lineage?: string;
  detailKind?: IconName;
  mapMember?: string;
  structure?: 'closed' | 'open' | 'panel';
  x: number;
  y: number;
  width?: number;
  height: number;
}

export type RelationEnd = 'one' | 'zero-or-one' | 'zero-or-many';

export interface RelationEnds {
  source: RelationEnd;
  target: RelationEnd;
  sourceShift?: number;
  sourceLabelled?: boolean;
  laneX?: number;
}

export interface EdgeModel {
  id: string;
  source: string;
  target: string;
  sourceHandle: string;
  targetHandle: string;
  kind: string;
  focused: boolean;
  dimmed: boolean;
  indirect: boolean;
  label?: string;
  shape?: 'curve' | 'step';
  affected?: boolean;
  onDemand?: boolean;
  offChange?: boolean;
  foldedSource?: boolean;
  foldedTarget?: boolean;
  trace?: 'up' | 'down';
  routeKey?: string;
  ends?: RelationEnds;
  route?: { x: number; y: number }[];
  cardRoute?: { x: number; y: number }[];
}

export interface RegionBox {
  region: Region;
  key?: string;
  label?: string;
  hint?: string;
  level?: number;
  toggleKey?: string;
  caption?: string;
  depthKey?: string;
  anchorId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  empty: boolean;
}

export interface CanvasModel {
  cards: CardModel[];
  edges: EdgeModel[];
  regions: RegionBox[];
  hiddenCount?: number;
  neighbors?: ReadonlyMap<string, CardNeighbors>;
  anchors?: ReadonlyMap<string, string>;
}

export const CARD_WIDTH = 320;
export const CARD_HEADER = 76;
export const ROW_HEIGHT = 32;
export const FOOTER_LINE = 22;
export const CARD_PADDING = 8;
export const CARD_BORDER = 1;
export const CARD_DIVIDER = 1;

export function measureCardHeight(rowCount: number, footerCount = 0): number {
  const memberBlock = rowCount === 0 ? 0 : rowCount * ROW_HEIGHT + CARD_PADDING;
  const footer = footerCount === 0 ? 0 : footerCount * FOOTER_LINE + CARD_PADDING * 2;
  const divider = rowCount + footerCount === 0 ? 0 : CARD_DIVIDER;

  return CARD_BORDER * 2 + CARD_HEADER + divider + memberBlock + footer;
}

export function measureRowCenter(rowIndex: number): number {
  return CARD_BORDER + CARD_HEADER + CARD_DIVIDER + CARD_PADDING / 2 + rowIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
}

export function formatHandle(side: 'in' | 'out', rowId: string | undefined): string {
  return rowId === undefined ? side : `${side}:${rowId}`;
}
