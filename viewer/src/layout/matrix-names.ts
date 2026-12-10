import { countWrappedLines, measureTextWidth } from './card-width';
import { splitAtWordBreaks } from './code-text';

export interface MatrixName {
  full: string;
  body: string;
  suffix: string;
}

export interface MatrixNames {
  prefix: string;
  namesById: ReadonlyMap<string, MatrixName>;
  width: number;
  lines: 1 | 2;
}

export interface MatrixNameFit {
  font: number;
  padding: number;
  minWidth: number;
  maxWidth: number;
}

const EXTENSION = /\.(?:tsx?|jsx?|mjs|cjs|vue|cs|json|s?css)$/i;
const LEADING_SEPARATORS = /^[._/-]+/;
const MIN_PREFIX_SHARE = 0.5;
const MIN_PREFIX_NAMES = 3;
const MIN_REMAINDER = 3;
const MIN_PREFIX_LENGTH = 3;

const splitLowerParts = (name: string) => splitAtWordBreaks(name).map((part) => part.replace(/[._/-]+$/, '').toLowerCase());

function countFirstParts(names: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();

  names.forEach((name) => {
    const first = splitLowerParts(name)[0] ?? '';

    counts.set(first, (counts.get(first) ?? 0) + 1);
  });

  return counts;
}

function extendPrefix(group: readonly string[][], length: number): number {
  const next = group[0]?.[length];
  const isShared = next !== undefined && group.every((parts) => parts.length > length + 1 && parts[length] === next);

  return isShared ? extendPrefix(group, length + 1) : length;
}

export function findCommonPrefix(names: readonly string[]): string {
  const [first, count] = [...countFirstParts(names)].sort((one, other) => other[1] - one[1])[0] ?? ['', 0];

  if (first.length < MIN_PREFIX_LENGTH || count < Math.max(MIN_PREFIX_NAMES, names.length * MIN_PREFIX_SHARE)) {
    return '';
  }

  const group = names.map(splitLowerParts).filter((parts) => parts[0] === first);
  const partCount = extendPrefix(group, 1);
  const spellings = names.filter((name) => splitLowerParts(name)[0] === first).map((name) => splitAtWordBreaks(name).slice(0, partCount).join('').replace(/[._/-]+$/, ''));

  return selectMostCommon(spellings);
}

function selectMostCommon(spellings: readonly string[]): string {
  const counts = new Map<string, number>();

  spellings.forEach((spelling) => counts.set(spelling, (counts.get(spelling) ?? 0) + 1));

  return [...counts].sort((one, other) => other[1] - one[1] || (one[0] < other[0] ? 1 : -1))[0]?.[0] ?? '';
}

export function shortenMatrixName(name: string, prefix: string): MatrixName {
  const extension = EXTENSION.exec(name)?.[0] ?? '';
  const stem = extension === '' ? name : name.slice(0, -extension.length);
  const isPrefixed = prefix !== '' && stem.toLowerCase().startsWith(prefix.toLowerCase());
  const remainder = isPrefixed ? stem.slice(prefix.length).replace(LEADING_SEPARATORS, '') : stem;
  const body = remainder.length >= MIN_REMAINDER ? remainder : stem;

  return { full: name, body, suffix: extension };
}

const WIDTH_STEP = 4;

function measureTwoLineWidth(name: MatrixName, fit: MatrixNameFit): number {
  const text = `${name.body}${name.suffix}`;
  const natural = Math.ceil(measureTextWidth(text, fit.font, 'ui') + fit.padding);
  const candidates = Array.from({ length: Math.max(1, Math.ceil((natural - fit.maxWidth) / WIDTH_STEP) + 1) }, (_, index) => fit.maxWidth + index * WIDTH_STEP);

  return candidates.find((width) => countWrappedLines(text, width - fit.padding, fit.font, 'ui') <= 2) ?? natural;
}

export function placeMatrixNames(entries: readonly { id: string; name: string }[], fit: MatrixNameFit, strippable = entries.length): MatrixNames {
  const prefix = findCommonPrefix(entries.slice(0, strippable).map((entry) => entry.name));
  const namesById = new Map(entries.map((entry, position) => [entry.id, shortenMatrixName(entry.name, position < strippable ? prefix : '')]));
  const widest = Math.max(0, ...[...namesById.values()].map((name) => measureTextWidth(`${name.body}${name.suffix}`, fit.font, 'ui')));
  const natural = Math.ceil(widest + fit.padding);
  const twoLines = Math.max(fit.maxWidth, ...[...namesById.values()].map((name) => measureTwoLineWidth(name, fit)));

  return { prefix, namesById, width: Math.max(fit.minWidth, Math.min(natural, twoLines)), lines: natural > twoLines ? 2 : 1 };
}
