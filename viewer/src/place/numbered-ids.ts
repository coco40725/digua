const FNV_OFFSET = 0x811c9dc5;

const FNV_PRIME = 0x01000193;

const MARK_LENGTH = 7;

const KEY_END = '\u0000';

const LIST_END = '\u0001';

export interface NumberedIds {
  readonly keys: readonly string[];
  readonly numbers: ReadonlyMap<string, number>;
}

function compareCodeUnits(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

export function listNumberedIds(keys: Iterable<string>): NumberedIds {
  const sorted = [...new Set(keys)].sort(compareCodeUnits);

  return { keys: sorted, numbers: new Map(sorted.map((id, index) => [id, index])) };
}

export function findIdNumber(numbered: NumberedIds, id: string | undefined): string | undefined {
  const number = id === undefined ? undefined : numbered.numbers.get(id);

  return number === undefined ? undefined : String(number);
}

export function findNumberedId(numbered: NumberedIds, text: string | undefined): string | undefined {
  if (text === undefined || !/^\d+$/.test(text)) {
    return undefined;
  }

  return numbered.keys[Number(text)];
}

function computeTextHash(hash: number, text: string): number {
  let mixed = hash;

  for (let index = 0; index < text.length; index += 1) {
    mixed = Math.imul(mixed ^ text.charCodeAt(index), FNV_PRIME) >>> 0;
  }

  return mixed;
}

export function computeReportMark(lists: readonly NumberedIds[]): string {
  const texts = lists.flatMap((list) => [...list.keys.map((key) => `${key}${KEY_END}`), LIST_END]);
  const hash = texts.reduce(computeTextHash, FNV_OFFSET);

  return hash.toString(36).padStart(MARK_LENGTH, '0');
}
