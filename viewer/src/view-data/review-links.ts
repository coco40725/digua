import { readRawPath } from './raw/relations';
import type { ImpactPath } from './review-units';

export interface Link {
  source: string;
  target: string;
  kind: string;
  pathKeys: Set<string>;
  indirect: boolean;
  offChange: boolean;
}

function addLink(links: Map<string, Link>, draft: Omit<Link, 'pathKeys'>, pathKey: string): void {
  const key = `${draft.source}>${draft.target}`;
  const link = links.get(key) ?? { ...draft, pathKeys: new Set<string>() };

  link.pathKeys.add(pathKey);
  links.set(key, link);
}

function addPathLinks(paths: readonly ImpactPath[], links: Map<string, Link>, external: boolean): void {
  for (const path of paths) {
    for (const edge of (readRawPath(path).edges ?? []).filter((candidate) => (candidate.kind === 'external') === external)) {
      addLink(links, { source: edge.from, target: edge.to, kind: edge.kind, indirect: false, offChange: edge.off_change === true }, path.key);
    }
  }
}

export function collectLinks(paths: readonly ImpactPath[]): Map<string, Link> {
  const links = new Map<string, Link>();

  addPathLinks(paths, links, false);
  addPathLinks(paths, links, true);

  return links;
}
