import type { ImpactReport, TableImpact } from './report-model';
import type { ReviewChange } from './review-changes';
import type { ImpactPath, ReviewUnit } from './review-units';
import { isWrittenTable } from './table-impacts';

export interface Link {
  source: string;
  target: string;
  kind: string;
  pathKeys: Set<string>;
  indirect: boolean;
}

export interface LinkRequest {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  unit: ReviewUnit;
  paths: readonly ImpactPath[];
}

function addLink(links: Map<string, Link>, draft: Omit<Link, 'pathKeys'>, pathKeys: Iterable<string>): void {
  const key = `${draft.source}>${draft.target}`;
  const link = links.get(key) ?? { ...draft, pathKeys: new Set<string>() };

  for (const pathKey of pathKeys) {
    link.pathKeys.add(pathKey);
  }

  links.set(key, link);
}

function findOwners(paths: readonly ImpactPath[], symbolId: string): string[] {
  return paths.filter((path) => path.symbolIds.includes(symbolId)).map((path) => path.key);
}

function addPathLinks(request: LinkRequest, links: Map<string, Link>): void {
  const edgeKinds = new Map(request.report.graph.edges.map((edge) => [`${edge.from}>${edge.to}`, edge.kind]));

  for (const path of request.paths) {
    path.symbolIds.slice(1).forEach((target, index) => {
      const source = path.symbolIds[index] ?? '';

      addLink(links, { source, target, kind: edgeKinds.get(`${source}>${target}`) ?? 'calls', indirect: false }, [path.key]);
    });
  }
}

function addTableLinks(request: LinkRequest, links: Map<string, Link>): void {
  const tableIds = new Set(request.unit.tables.map((table) => `table:${table.table}`));

  for (const edge of request.report.graph.edges) {
    const owners = findOwners(request.paths, edge.from);

    if ((edge.kind === 'reads' || edge.kind === 'writes') && tableIds.has(edge.to) && owners.length > 0) {
      addLink(links, { source: edge.from, target: edge.to, kind: edge.kind, indirect: false }, owners);
    }
  }
}

function addIndirectTableLinks(request: LinkRequest, links: Map<string, Link>): void {
  const linked = new Set([...links.values()].map((link) => link.target));
  const findTables = (changeKey: string): TableImpact[] => request.changes.find((change) => change.key === changeKey)?.tables ?? [];

  for (const path of request.paths) {
    const source = path.symbolIds.at(-1) ?? '';

    for (const table of findTables(path.changeKey).filter((candidate) => !linked.has(`table:${candidate.table}`))) {
      addLink(links, { source, target: `table:${table.table}`, kind: isWrittenTable(table) ? 'writes' : 'reads', indirect: true }, [path.key]);
    }
  }
}

function addExternalLinks(request: LinkRequest, links: Map<string, Link>): void {
  for (const call of request.report.external_calls ?? []) {
    const owners = findOwners(request.paths, call.from);

    if (owners.length > 0) {
      addLink(links, { source: call.from, target: `external:${call.service}`, kind: 'external', indirect: false }, owners);
    }
  }
}

export function collectLinks(request: LinkRequest): Map<string, Link> {
  const links = new Map<string, Link>();

  addPathLinks(request, links);
  addTableLinks(request, links);
  addIndirectTableLinks(request, links);
  addExternalLinks(request, links);

  return links;
}
