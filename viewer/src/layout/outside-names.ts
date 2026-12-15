import type { BoundaryDirection, BoundaryItem, BoundaryLink, DependencyBoundary } from '../filter/dependency-boundary';
import { translate, translatePlural } from '../i18n/translate';
import { measureRenderedWidth } from './card-width';
import { findCommonPrefix, shortenMatrixName } from './matrix-names';

export interface OutsideName {
  key: string;
  link: BoundaryLink;
  text: string;
}

export interface OutsideLine {
  names: OutsideName[];
  span: number;
}

export interface OutsideRow {
  direction: BoundaryDirection;
  lines: OutsideLine[];
  hidden: number;
}

export interface CardOutside {
  top: number;
  shortRows: OutsideRow[];
  fullRows: OutsideRow[];
  height: number;
  fullHeight: number;
}

export interface OutsideNames {
  prefix: string;
  factsHeight: number;
  byCard: ReadonlyMap<string, CardOutside>;
}

export const OUTSIDE_NAMES = { font: 12, line: 18, rowGap: 2, gap: 9, icon: 18, top: 80, rule: 1, padding: 6, bottom: 12, maxLines: 2 } as const;

const CARD_INNER_WIDTH = 232 - 2 * 14 - 2;
const LINE_WIDTH = CARD_INNER_WIDTH - OUTSIDE_NAMES.icon;
const MORE_PADDING = 14;
const DIRECTIONS: readonly BoundaryDirection[] = ['users', 'used'];

export const formatOutsideKey = (item: BoundaryItem) => `${item.direction}:${item.id}`;

export function describeBoundaryName(item: BoundaryItem): string {
  const external = item.external;

  if (external === undefined) {
    return item.unit?.name ?? item.id;
  }

  return external.kind === 'service' ? external.name : translate(`canvas.dependency.external.${external.kind}`);
}

export function wrapLines(widths: readonly number[], rowWidth: number, gap: number): number[][] {
  const lines: number[][] = [];
  let used = 0;

  widths.forEach((width, index) => {
    const line = lines.at(-1);
    const next = used + gap + width;

    if (line === undefined || next > rowWidth) {
      lines.push([index]);
      used = width;
    } else {
      line.push(index);
      used = next;
    }
  });

  return lines;
}

const measureNameWidth = (text: string) => Math.ceil(measureRenderedWidth(text, OUTSIDE_NAMES.font, 'ui'));
const describeMore = (hidden: number) => translatePlural('canvas.dependency.boundary.more', hidden);
const measureSpan = (widths: readonly number[], line: readonly number[]) => (line.length === 1 ? Math.max(1, Math.ceil((widths[line[0] ?? 0] ?? 0) / LINE_WIDTH)) : 1);
const countSpans = (widths: readonly number[]) => wrapLines(widths, LINE_WIDTH, OUTSIDE_NAMES.gap).reduce((sum, line) => sum + measureSpan(widths, line), 0);

function wrapNames(direction: BoundaryDirection, names: readonly OutsideName[], hidden: number): OutsideRow {
  const widths = names.map((name) => measureNameWidth(name.text));
  const withMore = hidden > 0 ? [...widths, measureNameWidth(describeMore(hidden)) + MORE_PADDING] : widths;
  const lines = wrapLines(withMore, LINE_WIDTH, OUTSIDE_NAMES.gap).map((line) => ({ names: line.filter((index) => index < names.length).map((index) => names[index] as OutsideName), span: measureSpan(withMore, line) }));

  return { direction, lines, hidden };
}

function fitRow(direction: BoundaryDirection, names: readonly OutsideName[]): OutsideRow {
  const widths = names.map((name) => measureNameWidth(name.text));
  const isFitting = (shown: number) => countSpans([...widths.slice(0, shown), measureNameWidth(describeMore(names.length - shown)) + MORE_PADDING]) <= OUTSIDE_NAMES.maxLines;

  if (countSpans(widths) <= OUTSIDE_NAMES.maxLines) {
    return wrapNames(direction, names, 0);
  }

  const shown = Array.from({ length: names.length }, (_, index) => names.length - 1 - index).find(isFitting) ?? 0;

  return wrapNames(direction, names.slice(0, shown), names.length - shown);
}

function measureOutsideHeight(outsideRows: readonly OutsideRow[], top: number, extraLines = 0): number {
  const lineCount = outsideRows.reduce((sum, row) => sum + row.lines.reduce((spans, line) => spans + line.span, 0) + Number(row.hidden > 0 && row.lines.length === 0), 0) + extraLines;
  const gaps = Math.max(0, outsideRows.length + extraLines - 1) * OUTSIDE_NAMES.rowGap;

  return outsideRows.length === 0 ? 0 : top + OUTSIDE_NAMES.rule + OUTSIDE_NAMES.padding + lineCount * OUTSIDE_NAMES.line + gaps + OUTSIDE_NAMES.bottom;
}

function describePrefix(prefix: string, names: readonly string[]): string {
  const stripped = names.map((name) => ({ name, short: shortenMatrixName(name, prefix) })).find(({ name, short }) => short.body.length + short.suffix.length < name.length);

  return stripped === undefined ? '' : stripped.name.slice(0, stripped.name.length - stripped.short.body.length - stripped.short.suffix.length);
}

function listDistinctNames(boundary: DependencyBoundary): string[] {
  const byId = new Map([...boundary.users, ...boundary.used].map((item) => [item.id, describeBoundaryName(item)]));

  return [...byId.values()];
}

function shortenName(item: BoundaryItem, prefix: string): string {
  const name = shortenMatrixName(describeBoundaryName(item), prefix);

  return `${name.body}${name.suffix}`;
}

function placeCard(links: Record<BoundaryDirection, BoundaryLink[]>, prefix: string, top: number): CardOutside {
  const named = DIRECTIONS.filter((direction) => links[direction].length > 0).map((direction) => ({ direction, names: links[direction].map((link) => ({ key: formatOutsideKey(link.item), link, text: shortenName(link.item, prefix) })) }));
  const shortRows = named.map(({ direction, names }) => fitRow(direction, names));
  const fullRows = named.map(({ direction, names }) => wrapNames(direction, names, 0));
  const isCut = shortRows.some((row) => row.hidden > 0);

  return { top, shortRows, fullRows, height: measureOutsideHeight(shortRows, top), fullHeight: isCut ? measureOutsideHeight(fullRows, top, 1) : measureOutsideHeight(shortRows, top) };
}

export function placeOutsideNames(boundary: DependencyBoundary, factsHeight = 0): OutsideNames {
  const names = listDistinctNames(boundary);
  const prefix = findCommonPrefix(names);
  const top = OUTSIDE_NAMES.top + factsHeight;
  const byCard = new Map([...boundary.linksByCard].map(([cardId, links]) => [cardId, placeCard(links, prefix, top)]));

  return { prefix: describePrefix(prefix, names), factsHeight, byCard };
}
