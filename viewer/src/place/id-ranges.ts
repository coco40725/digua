import type { NumberedIds } from './numbered-ids';

const RANGE_SEPARATOR = '.';

const RANGE_TEXT = /^(\d+)(?:-(\d+))?$/;

interface IdRange {
  first: number;
  last: number;
}

function groupRanges(numbers: readonly number[]): IdRange[] {
  return numbers.reduce<IdRange[]>((ranges, number) => {
    const current = ranges.at(-1);

    if (current !== undefined && number === current.last + 1) {
      current.last = number;
    } else {
      ranges.push({ first: number, last: number });
    }

    return ranges;
  }, []);
}

export function encodeIdRanges(numbered: NumberedIds, checkedIds: Iterable<string>): string | undefined {
  const numbers = [...new Set(checkedIds)].flatMap((id) => numbered.numbers.get(id) ?? []).sort((left, right) => left - right);
  const texts = groupRanges(numbers).map(({ first, last }) => (first === last ? String(first) : `${first}-${last}`));

  return texts.length === 0 ? undefined : texts.join(RANGE_SEPARATOR);
}

export function decodeIdRanges(numbered: NumberedIds, text: string): string[] {
  return text.split(RANGE_SEPARATOR).flatMap((part) => {
    const match = RANGE_TEXT.exec(part);

    return match === null ? [] : numbered.keys.slice(Number(match[1]), Number(match[2] ?? match[1]) + 1);
  });
}
