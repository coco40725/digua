import type { ClassKind, DependencyUnit } from '../view-data/architecture';

const KIND_ORDER: readonly ClassKind[] = ['component', 'hook', 'function', 'operation', 'class', 'record', 'struct', 'interface', 'enum', 'delegate'];
const KIND_SEPARATOR = ' · ';
const FOLDER_MARK = '/';

interface KindCount {
  kind: ClassKind;
  count: number;
}

function listKindCounts(unit: Pick<DependencyUnit, 'kinds'>): KindCount[] {
  return KIND_ORDER.flatMap((kind) => {
    const count = unit.kinds?.[kind] ?? 0;

    return count > 0 ? [{ kind, count }] : [];
  });
}

export function describeKindSummary(unit: Pick<DependencyUnit, 'kinds'>): string {
  const counts = listKindCounts(unit).sort((one, other) => other.count - one.count);

  return counts.map(({ kind, count }) => `${count} ${kind}`).join(KIND_SEPARATOR);
}

export function formatUnitName(unit: Pick<DependencyUnit, 'kind' | 'name'>): string {
  return unit.kind === 'folder' ? `${unit.name}${FOLDER_MARK}` : unit.name;
}

export function hasUnitFacts(units: readonly Pick<DependencyUnit, 'kinds'>[]): boolean {
  return units.some((unit) => listKindCounts(unit).length > 0);
}
