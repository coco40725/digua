import type { DependencyMap, DependencyUnit } from '../view-data/architecture';
import type { FileClass } from '../view-data/file-cards';
import { listTrail } from './dependency-level';
import type { TreeFolder } from './file-tree';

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

function collectFolderFiles(folder: TreeFolder): string[] {
  return [...folder.files.map((file) => file.path), ...folder.folders.flatMap(collectFolderFiles)];
}

function findCommonTrail(one: readonly DependencyUnit[], other: readonly DependencyUnit[]): DependencyUnit[] {
  const shared: DependencyUnit[] = [];

  for (let index = 0; index < one.length && index < other.length; index += 1) {
    const candidate = one[index];

    if (candidate === undefined || candidate.id !== other[index]?.id) break;
    shared.push(candidate);
  }

  return shared;
}

function collectFolderTrails(map: DependencyMap, folder: TreeFolder, fileClasses: ReadonlyMap<string, readonly FileClass[]>): DependencyUnit[][] {
  const unitsById = new Map(map.units.map((unit) => [unit.id, unit]));

  return collectFolderFiles(folder)
    .flatMap((path) => fileClasses.get(path) ?? [])
    .flatMap((entry) => {
      const unit = unitsById.get(entry.classKey);
      const trail = unit === undefined ? [] : listTrail(unitsById, unit.parent);

      return trail.length > 0 ? [trail] : [];
    });
}

export function findFolderDependencyScope(
  map: DependencyMap | undefined,
  folder: TreeFolder,
  fileClasses: ReadonlyMap<string, readonly FileClass[]>,
  isRootProject: boolean,
): string | undefined {
  if (map === undefined) return undefined;

  const validScopes = new Set(map.levels.flatMap((level) => (level.scope === undefined ? [] : [level.scope])));

  if (isRootProject) {
    const projectUnit = map.units.find((unit) => unit.parent === undefined && unit.name === folder.name && validScopes.has(unit.id));

    if (projectUnit !== undefined) return projectUnit.id;
  }

  const trails = collectFolderTrails(map, folder, fileClasses);

  if (trails.length === 0) return undefined;

  const common = trails.slice(1).reduce((prefix, trail) => findCommonTrail(prefix, trail), trails[0] ?? []);

  return [...common].reverse().find((unit) => validScopes.has(unit.id))?.id;
}
