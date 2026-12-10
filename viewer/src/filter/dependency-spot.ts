import type { DependencyMap } from '../view-data/architecture';

export type DependencySpot = { scope: string | null; card: string } | { table: string };

const CLASS_PREFIX = 'class:';
const TABLE_PREFIX = 'table:';
const EXTERNAL_PREFIX = 'external:';
const PLAIN_ROW = /^(table|external|module|project|col|route-[a-z]+):/;

function readUnitId(targetId: string): string {
  if (targetId.startsWith(CLASS_PREFIX)) {
    return targetId.slice(CLASS_PREFIX.length);
  }

  const separator = targetId.indexOf('#');

  return separator > 0 && !PLAIN_ROW.test(targetId) ? targetId.slice(0, separator) : targetId;
}

export function findDependencySpot(map: DependencyMap | undefined, targetId: string): DependencySpot | undefined {
  if (targetId.startsWith(TABLE_PREFIX)) {
    return { table: targetId.slice(TABLE_PREFIX.length) };
  }

  if (targetId.startsWith(EXTERNAL_PREFIX)) {
    const group = map?.service_groups?.[targetId];

    return group === undefined ? undefined : { scope: null, card: group };
  }

  const unitId = readUnitId(targetId);
  const unit = map?.units.find((candidate) => candidate.id === unitId);

  return unit === undefined ? undefined : { scope: unit.parent ?? null, card: unit.id };
}
