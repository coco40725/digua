import { translate } from '../i18n/translate';
import type { DependencyUnit } from '../view-data/architecture';
import type { NeighborCard } from '../view-data/card-neighbors';
import type { ViewData } from '../view-data/view-data';

export interface NeighborEntry {
  card: NeighborCard;
  path?: string;
}

export interface NeighborGroup {
  key: string;
  name: string;
  groups: NeighborGroup[];
  cards: NeighborEntry[];
  count: number;
  cardIds: string[];
}

export interface NeighborTree {
  groups: NeighborGroup[];
  cards: NeighborEntry[];
  autoCollapsed: boolean;
}

interface GroupDraft {
  key: string;
  name: string;
  groups: Map<string, GroupDraft>;
  cards: NeighborEntry[];
}

const FLAT_LIMIT = 4;
const AUTO_COLLAPSE_LIMIT = 6;
const CLASS_PREFIX = 'class:';
const TABLE_PREFIX = 'table:';
const EXTERNAL_PREFIX = 'external:';
const pathCache = new WeakMap<ViewData, Map<string, string[]>>();

function readUnitChain(unit: DependencyUnit, unitsById: ReadonlyMap<string, DependencyUnit>): string[] {
  const parent = unit.parent === undefined ? undefined : unitsById.get(unit.parent);

  return parent === undefined ? [] : [...readUnitChain(parent, unitsById), parent.name];
}

function addMapProjectPaths(report: ViewData, paths: Map<string, string[]>): void {
  for (const project of report.architecture?.map.projects ?? []) {
    for (const module of project.modules) {
      const inner = module.name.startsWith(`${project.name}.`) ? module.name.slice(project.name.length + 1) : module.name;
      const segments = inner === project.name || inner === '' ? [project.name] : [project.name, ...inner.split('.')];

      module.classes.forEach((cls) => {
        if (!paths.has(cls.key)) {
          paths.set(cls.key, segments);
          paths.set(`${CLASS_PREFIX}${cls.key}`, segments);
        }
      });
    }
  }
}

export function formatNeighborGroupKey(scopeKey: string, side: string, groupKey: string): string {
  return `${scopeKey}|${side}:${groupKey}`;
}

export function listGroupKeys(groups: readonly NeighborGroup[], scopeKey: string, side: string): string[] {
  return groups.flatMap((group) => [
    formatNeighborGroupKey(scopeKey, side, group.key),
    ...listGroupKeys(group.groups, scopeKey, side),
  ]);
}

export function mapNeighborPaths(report: ViewData): Map<string, string[]> {
  const cached = pathCache.get(report);

  if (cached !== undefined) {
    return cached;
  }

  const paths = new Map<string, string[]>();
  const units = report.architecture?.dependencies?.units ?? [];
  const unitsById = new Map(units.map((unit) => [unit.id, unit]));

  for (const unit of units) {
    const chain = readUnitChain(unit, unitsById);

    paths.set(unit.id, chain);

    if (unit.kind === 'class') {
      paths.set(`${CLASS_PREFIX}${unit.id}`, chain);
    }
  }

  addMapProjectPaths(report, paths);
  pathCache.set(report, paths);

  return paths;
}

function findNeighborPath(cardId: string, pathsByCard: ReadonlyMap<string, string[]>): string[] {
  const mapped = pathsByCard.get(cardId);

  if (mapped !== undefined && mapped.length > 0) {
    return mapped;
  }

  if (cardId.startsWith(TABLE_PREFIX)) {
    return [translate('canvas.tag.database')];
  }

  return cardId.startsWith(EXTERNAL_PREFIX) ? [translate('canvas.tag.external')] : [];
}

function insertNeighbor(root: GroupDraft, segments: readonly string[], neighbor: NeighborCard): void {
  let cursor = root;

  for (const segment of segments) {
    const child = cursor.groups.get(segment) ?? { key: `${cursor.key}/${segment}`, name: segment, groups: new Map(), cards: [] };

    cursor.groups.set(segment, child);
    cursor = child;
  }

  cursor.cards.push({ card: neighbor });
}

function compareGroups(left: NeighborGroup, right: NeighborGroup): number {
  return right.count - left.count || left.name.localeCompare(right.name);
}

function formatEntrySortKey(entry: NeighborEntry): string {
  return entry.path === undefined ? entry.card.title : `${entry.path}/${entry.card.title}`;
}

function compareEntries(left: NeighborEntry, right: NeighborEntry): number {
  return formatEntrySortKey(left).localeCompare(formatEntrySortKey(right));
}

function formatChildPath(prefix: string, current: string | undefined): string {
  return current === undefined ? prefix : `${prefix}/${current}`;
}

function listAllEntries(group: NeighborGroup): NeighborEntry[] {
  return [...group.cards, ...group.groups.flatMap(listAllEntries)].map((entry) => ({
    card: entry.card,
    path: formatChildPath(group.name, entry.path),
  }));
}

function buildGroup(draft: GroupDraft, isSubgroup: boolean): NeighborGroup {
  const rawGroups = [...draft.groups.values()].map((child) => buildGroup(child, true));
  const cards = [...draft.cards];
  const groups: NeighborGroup[] = [];

  for (const child of rawGroups) {
    if (child.count === 1) {
      cards.push(...listAllEntries(child));
    } else {
      groups.push(child);
    }
  }

  groups.sort(compareGroups);
  cards.sort(compareEntries);

  if (isSubgroup && cards.length === 0 && groups.length === 1 && groups[0] !== undefined) {
    return { ...groups[0], name: `${draft.name} / ${groups[0].name}` };
  }

  const cardIds = [...cards.map((entry) => entry.card.id), ...groups.flatMap((group) => group.cardIds)];

  return { key: draft.key, name: draft.name, groups, cards, count: cardIds.length, cardIds };
}

function buildFlatEntries(neighbors: readonly NeighborCard[], pathsByCard: ReadonlyMap<string, string[]>): NeighborEntry[] {
  const counts = new Map<string, number>();

  neighbors.forEach((neighbor) => counts.set(neighbor.title, (counts.get(neighbor.title) ?? 0) + 1));

  return neighbors.map((neighbor) => {
    if ((counts.get(neighbor.title) ?? 0) < 2) {
      return { card: neighbor };
    }

    const segments = findNeighborPath(neighbor.id, pathsByCard);

    return segments.length === 0 ? { card: neighbor } : { card: neighbor, path: segments.slice(-2).join('/') };
  });
}

export function buildNeighborTree(neighbors: readonly NeighborCard[], pathsByCard: ReadonlyMap<string, string[]>): NeighborTree {
  if (neighbors.length <= FLAT_LIMIT) {
    return { groups: [], cards: buildFlatEntries(neighbors, pathsByCard), autoCollapsed: false };
  }

  const root: GroupDraft = { key: 'root', name: '', groups: new Map(), cards: [] };

  for (const neighbor of neighbors) {
    insertNeighbor(root, findNeighborPath(neighbor.id, pathsByCard), neighbor);
  }

  if (root.groups.size === 0) {
    return { groups: [], cards: buildFlatEntries(neighbors, pathsByCard), autoCollapsed: false };
  }

  const groups = [...root.groups.values()].map((child) => buildGroup(child, false)).sort(compareGroups);
  const cards = [...root.cards].sort(compareEntries);

  return { groups, cards, autoCollapsed: neighbors.length > AUTO_COLLAPSE_LIMIT };
}
