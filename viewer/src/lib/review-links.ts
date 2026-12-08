import type { ImpactReport } from './report-model';
import type { ReviewChange } from './review-changes';
import type { ImpactPath, ReviewUnit } from './review-units';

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

function addPathLinks(request: LinkRequest, links: Map<string, Link>): void {
  for (const path of request.paths) {
    for (const edge of path.edges ?? []) {
      addLink(links, { source: edge.from, target: edge.to, kind: edge.kind, indirect: false }, [path.key]);
    }
  }
}

function addExternalLinks(request: LinkRequest, links: Map<string, Link>): void {
  for (const call of request.report.external_calls ?? []) {
    const owners = request.paths.filter((path) => path.symbolIds.includes(call.from)).map((path) => path.key);

    if (owners.length > 0) {
      addLink(links, { source: call.from, target: `external:${call.service}`, kind: 'external', indirect: false }, owners);
    }
  }
}

export function collectLinks(request: LinkRequest): Map<string, Link> {
  const links = new Map<string, Link>();

  addPathLinks(request, links);
  addExternalLinks(request, links);

  return links;
}
