import type { ReviewUnit } from '../view-data/review-units';

export function filterUnits(units: readonly ReviewUnit[], query: string): ReviewUnit[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return [...units];
  }

  return units.filter((unit) => unit.title.toLowerCase().includes(needle)
    || unit.paths.some((path) => path.names.some((name) => name.toLowerCase().includes(needle))));
}
