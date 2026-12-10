import type { CatalogEntry, CatalogSection } from '../view-data/entry-catalog';

export interface CatalogGroup {
  key: string;
  label: string;
  entries: CatalogEntry[];
}

const GROUPING_THRESHOLD = 6;
const ROOT_GROUP = '/';

function groupRoutePath(path: string): string {
  const segments = path.split('/').filter((segment) => segment !== '' && segment !== '*');
  const [first, second] = segments;

  if (first === undefined) {
    return ROOT_GROUP;
  }

  return first === 'api' && second !== undefined ? `/api/${second}` : `/${first}`;
}

export function findGroupLabel(entry: Pick<CatalogEntry, 'kind' | 'label'>): string {
  if (entry.kind === 'page') {
    return groupRoutePath(entry.label);
  }

  if (entry.kind === 'http') {
    return groupRoutePath(entry.label.split(' ').at(-1) ?? entry.label);
  }

  return entry.label.split(/[./]/)[0] ?? entry.label;
}

export function groupSectionEntries(section: CatalogSection): CatalogGroup[] {
  if (section.entries.length <= GROUPING_THRESHOLD) {
    return [{ key: `${section.label}:all`, label: '', entries: section.entries }];
  }

  const byLabel = new Map<string, CatalogEntry[]>();

  section.entries.forEach((entry) => {
    const label = findGroupLabel(entry);

    byLabel.set(label, [...(byLabel.get(label) ?? []), entry]);
  });

  return [...byLabel.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([label, entries]) => ({ key: `${section.label}:${label}`, label, entries }));
}

function listSearchTexts(entry: CatalogEntry): string[] {
  return [entry.label, entry.summary, ...entry.routes.flatMap((route) => [route.label, route.summary])];
}

export function isMatchingEntry(entry: CatalogEntry, query: string): boolean {
  const needle = query.trim().toLowerCase();

  return needle === '' || listSearchTexts(entry).some((text) => text.toLowerCase().includes(needle));
}

export function filterSections(sections: readonly CatalogSection[], query: string): CatalogSection[] {
  return sections
    .map((section) => ({ label: section.label, entries: section.entries.filter((entry) => isMatchingEntry(entry, query)) }))
    .filter((section) => section.entries.length > 0);
}
