import type { ReviewUnit } from '../view-data/review-units';

export interface UnitGroup {
  key: string;
  label: string;
  units: ReviewUnit[];
}

export const MIN_GROUPED_UNITS = 7;
export const SHOWN_UNIT_LIMIT = 5;

function splitRoute(title: string): string[] {
  return title.split('/').filter((segment) => segment.length > 0);
}

function measureCommonDepth(routes: readonly string[][]): number {
  const [first = [], ...others] = routes;
  let depth = 0;

  while (depth < first.length && others.every((route) => route[depth] === first[depth])) {
    depth += 1;
  }

  return depth;
}

function formatPrefix(segments: readonly string[]): string {
  return `/${segments.join('/')}`;
}

export function groupUnitsByRoute(units: readonly ReviewUnit[]): UnitGroup[] | undefined {
  const routes = units.map((unit) => splitRoute(unit.title));
  const isRouteList = units.every((unit) => unit.title.startsWith('/'));
  const commonDepth = measureCommonDepth(routes);
  const groupsByKey = new Map<string, UnitGroup>();

  if (!isRouteList || units.length < MIN_GROUPED_UNITS) {
    return undefined;
  }

  units.forEach((unit, index) => {
    const label = formatPrefix((routes[index] ?? []).slice(0, commonDepth + 1));
    const group = groupsByKey.get(label) ?? { key: `group:${label}`, label, units: [] };

    group.units.push(unit);
    groupsByKey.set(label, group);
  });

  const groups = [...groupsByKey.values()];

  return groups.length > 1 && groups.length < units.length ? groups : undefined;
}

export function listShownUnits(group: UnitGroup, expanded: boolean, selectedKey: string | undefined): ReviewUnit[] {
  if (expanded || group.units.length <= SHOWN_UNIT_LIMIT) {
    return group.units;
  }

  const shown = group.units.slice(0, SHOWN_UNIT_LIMIT);
  const selected = group.units.find((unit) => unit.key === selectedKey);

  return selected === undefined || shown.includes(selected) ? shown : [...shown, selected];
}
