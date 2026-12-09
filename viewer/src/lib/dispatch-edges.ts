const DISPATCH_LABELS: Partial<Record<string, string>> = { implements: '實作', overrides: '覆寫' };

export const isDispatchKind = (kind: string) => DISPATCH_LABELS[kind] !== undefined;

export function describeDispatchEdge(kind: string): string | undefined {
  return DISPATCH_LABELS[kind];
}

const RELATIONS: Partial<Record<string, { up: string; down: string }>> = {
  implements: { up: '介面', down: '實作' },
  overrides: { up: '父類別', down: '覆寫' },
};

export function describeDispatchRelation(kind: string | undefined, side: 'up' | 'down'): string | undefined {
  return kind === undefined ? undefined : RELATIONS[kind]?.[side];
}
