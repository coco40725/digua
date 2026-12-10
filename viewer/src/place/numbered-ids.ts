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
