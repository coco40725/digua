export interface PickEntry {
  targetId: string;
  cardId: string | undefined;
  number: number;
  nested: boolean;
}

export function listPickEntries(targetIds: readonly string[], findCardId: (targetId: string) => string | undefined): PickEntry[] {
  const entries = targetIds.map((targetId, index): PickEntry => ({ targetId, cardId: findCardId(targetId), number: index + 1, nested: false }));
  const pickedCards = new Set(entries.filter((entry) => entry.cardId === entry.targetId).map((entry) => entry.targetId));
  const isChild = (entry: PickEntry) => entry.cardId !== undefined && entry.cardId !== entry.targetId && pickedCards.has(entry.cardId);
  const children = entries.filter(isChild);

  return entries.filter((entry) => !isChild(entry)).flatMap((entry) => [entry, ...children.filter((child) => child.cardId === entry.targetId).map((child) => ({ ...child, nested: true }))]);
}
