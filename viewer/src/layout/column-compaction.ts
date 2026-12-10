import type { CardModel, RegionBox } from '../view-data/card-model';
import { readCardWidth } from './card-width';
import type { LaidOutCanvas } from './elk-result';
import type { LayoutGroup } from '../view-data/layout-groups';

const STACK_GAP = 24;
const ROOT_GAP = 56;
const PADDING_TOP = [64, 64, 56];
const PADDING_BOTTOM = [40, 36, 32];

interface Sheet {
  cards: Map<string, CardModel>;
  regions: Map<string, RegionBox>;
}

interface Block {
  child: LayoutGroup | string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function readPadding(table: readonly number[], level: number): number {
  return table[Math.min(level, table.length - 1)] ?? 0;
}

function readBlock(sheet: Sheet, child: LayoutGroup | string): Block | undefined {
  if (typeof child === 'string') {
    const card = sheet.cards.get(child);

    return card && { child, x: card.x ?? 0, y: card.y ?? 0, width: card.width ?? readCardWidth(card), height: card.height };
  }

  const region = sheet.regions.get(child.id);

  return region && { child, x: region.x, y: region.y, width: region.width, height: region.height };
}

function moveGroup(sheet: Sheet, group: LayoutGroup, shift: number): void {
  const region = sheet.regions.get(group.id);

  if (region !== undefined) {
    region.y += shift;
  }

  for (const child of group.children) {
    moveChild(sheet, child, shift);
  }
}

function moveChild(sheet: Sheet, child: LayoutGroup | string, shift: number): void {
  if (typeof child !== 'string') {
    moveGroup(sheet, child, shift);
    return;
  }

  const card = sheet.cards.get(child);

  if (card !== undefined) {
    card.y = (card.y ?? 0) + shift;
  }
}

function isSharingColumn(left: Block, right: Block): boolean {
  return left.x < right.x + right.width && right.x < left.x + left.width;
}

function settleBlocks(sheet: Sheet, blocks: readonly Block[], top: number, gap: number): number {
  const settled: Block[] = [];

  for (const block of [...blocks].sort((left, right) => left.y - right.y || left.x - right.x)) {
    const below = settled.filter((placed) => isSharingColumn(placed, block)).map((placed) => placed.y + placed.height + gap);
    const settledTop = Math.max(top, ...below);

    moveChild(sheet, block.child, settledTop - block.y);
    settled.push({ ...block, y: settledTop });
  }

  return Math.max(...settled.map((block) => block.y + block.height));
}

function stackBlocks(sheet: Sheet, children: readonly (LayoutGroup | string)[], top: number | undefined, gap: number): number | undefined {
  const blocks = children.flatMap((child) => readBlock(sheet, child) ?? []);

  if (blocks.length === 0) {
    return undefined;
  }

  const start = top ?? Math.min(...blocks.map((block) => block.y));

  return settleBlocks(sheet, blocks, start, gap);
}

function compactGroup(sheet: Sheet, group: LayoutGroup): void {
  group.children.forEach((child) => typeof child !== 'string' && compactGroup(sheet, child));

  const region = sheet.regions.get(group.id);
  const bottom = region && stackBlocks(sheet, group.children, region.y + readPadding(PADDING_TOP, group.level), STACK_GAP);

  if (region !== undefined && bottom !== undefined) {
    region.height = bottom + readPadding(PADDING_BOTTOM, group.level) - region.y;
  }
}

export function compactColumns(layout: LaidOutCanvas, groups: readonly LayoutGroup[]): LaidOutCanvas {
  const sheet: Sheet = {
    cards: new Map(layout.cards.map((card) => [card.id, { ...card }])),
    regions: new Map(layout.regions.flatMap((box) => (box.key === undefined ? [] : [[box.key, { ...box }] as const]))),
  };

  groups.forEach((group) => compactGroup(sheet, group));
  stackBlocks(sheet, groups, undefined, ROOT_GAP);

  return {
    ...layout,
    cards: layout.cards.map((card) => sheet.cards.get(card.id) ?? card),
    regions: layout.regions.map((box) => (box.key === undefined ? box : (sheet.regions.get(box.key) ?? box))),
    routes: new Map(),
  };
}
